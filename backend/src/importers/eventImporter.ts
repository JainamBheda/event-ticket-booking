import { createHash } from 'node:crypto';
import { inTransaction, type Database } from '../db/database';
import { MAX_TICKET_TYPES, type EventCategory } from '../domain/event';
import { SqliteEventRepository, type NewEvent, type NewTicketType } from '../repositories/eventRepository';
import type { ListingSite } from './district';
import { FetchError, IMPORTER_AGENT_TOKEN, type FetchText } from './http';
import { robotsAllows } from './robots';
import { extractEvents, type ScrapedEvent, type ScrapedOffer } from './schemaOrg';

export interface ImportOptions {
  site: ListingSite;
  /** City slugs to read, e.g. ["mumbai", "pune"]. */
  cities: readonly string[];
  /** Most events taken from each listing page, which keeps the number of requests small. */
  perListing: number;
  fetchText: FetchText;
  now: () => Date;
  /** Pause between two requests to the site. */
  delayMs: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
}

export interface ImportSummary {
  created: number;
  updated: number;
  /** Events the pages described but that can't be sold here (no price or no venue). */
  skipped: number;
  /** Pages that could not be fetched. */
  failedPages: number;
  /** Pages robots.txt asks crawlers not to fetch. */
  blockedPages: number;
}

/** Seats are not published, so imported events get a plausible, stable number of demo seats. */
const MIN_DEMO_SEATS = 60;
const MAX_DEMO_SEATS = 400;

function hashOf(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** "Satinder Sartaaj Live" + url -> "SATINDER-SARTAAJ-LIVE-K3F9": readable, and stable for one listing. */
function codeFor(name: string, url: string, attempt: number): string {
  const words = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .toUpperCase()
    .split(' ')
    .filter(Boolean);
  const base = words.join('-').slice(0, 24).replace(/-+$/, '') || 'EVENT';
  const suffix = BigInt(`0x${hashOf(`${url}#${attempt}`).slice(0, 12)}`).toString(36).toUpperCase().slice(0, 4);
  return `${base}-${suffix}`;
}

function demoSeatsFor(url: string): number {
  const span = MAX_DEMO_SEATS - MIN_DEMO_SEATS + 1;
  return MIN_DEMO_SEATS + (parseInt(hashOf(url).slice(0, 8), 16) % span);
}

/**
 * The listing's ticket options (e.g. Silver / Gold / Diamond) become ticket types sharing the demo seats;
 * cheaper types get more seats, as at a real venue. An unnamed price becomes "General".
 */
function ticketTypesFrom(offers: ScrapedOffer[], totalSeats: number): NewTicketType[] {
  const byName = new Map<string, { name: string; priceCents: number }>();
  for (const offer of offers) {
    const name = shorten(offer.name ?? 'General', 40);
    // Offers are cheapest first, so a repeated name keeps its lowest price.
    if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), { name, priceCents: offer.priceCents });
  }
  const types = [...byName.values()].slice(0, MAX_TICKET_TYPES);
  const weights = types.map((_, index) => types.length - index);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let given = 0;
  return types.map((type, index) => {
    const isLast = index === types.length - 1;
    const seats = isLast ? totalSeats - given : Math.max(1, Math.floor((totalSeats * weights[index]) / totalWeight));
    given += seats;
    return { ...type, seatsAvailable: seats };
  });
}

/** Details from the event's own page win; the listing fills any gaps. */
function merge(listing: ScrapedEvent, page: ScrapedEvent | null): ScrapedEvent {
  if (!page) return listing;
  return {
    name: page.name,
    url: listing.url,
    startsAt: page.startsAt,
    // The listing's end date can span every show, so a single show keeps only its own end time.
    endsAt: page.endsAt,
    venue: page.venue ?? listing.venue,
    city: page.city ?? listing.city,
    imageUrl: page.imageUrl ?? listing.imageUrl,
    description: page.description ?? listing.description,
    offers: page.offers.length > 0 ? page.offers : listing.offers,
  };
}

/**
 * Imports upcoming events from a site's public listing pages: reads each listing, then each chosen event's
 * own page for its description and ticket prices, and saves them here. Running it again updates the events
 * it imported before (matched by their page URL) instead of adding duplicates; their seats and bookings
 * are kept. It honours robots.txt and waits `delayMs` between requests.
 */
export async function importEvents(db: Database, options: ImportOptions): Promise<ImportSummary> {
  const { site, perListing } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const log = options.log ?? (() => undefined);
  const events = new SqliteEventRepository(db);
  const summary: ImportSummary = { created: 0, updated: 0, skipped: 0, failedPages: 0, blockedPages: 0 };
  const listings = site.listings(options.cities);

  let requests = 0;
  const fetchPolitely = async (url: string): Promise<string> => {
    if (requests > 0) await sleep(options.delayMs);
    requests += 1;
    return options.fetchText(url);
  };

  let robotsTxt: string;
  try {
    robotsTxt = await fetchPolitely(`${site.origin}/robots.txt`);
  } catch (error) {
    // RFC 9309: a missing robots.txt (4xx) allows everything; one that can't be read allows nothing.
    if (!(error instanceof FetchError && error.status >= 400 && error.status < 500)) {
      log(`Not importing from ${site.name}: its robots.txt could not be read (${String(error)})`);
      summary.blockedPages = listings.length;
      return summary;
    }
    robotsTxt = '';
  }
  const allowed = (url: string) => robotsAllows(robotsTxt, url, IMPORTER_AGENT_TOKEN);

  const readPage = async (url: string): Promise<ScrapedEvent[] | null> => {
    if (!allowed(url)) {
      summary.blockedPages += 1;
      return null;
    }
    try {
      return extractEvents(await fetchPolitely(url));
    } catch (error) {
      summary.failedPages += 1;
      log(`Could not read ${url}: ${String(error)}`);
      return null;
    }
  };

  const seen = new Set<string>();
  for (const listing of listings) {
    const found = await readPage(listing.url);
    if (!found) continue;

    const now = options.now().toISOString();
    const picks = found
      .filter((event) => event.url && site.isEventPage(event.url) && event.startsAt > now && !seen.has(event.url))
      .slice(0, perListing);

    for (const pick of picks) {
      const url = pick.url as string;
      seen.add(url);
      // The event page lists every show; take the next one.
      const shows = (await readPage(url))?.filter((show) => (show.url ?? url) === url && show.startsAt > now) ?? [];
      const next = shows.sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null;
      const outcome = save(events, db, site, merge(pick, next), listing.category, options.now());
      summary[outcome] += 1;
    }
  }

  log(
    `Imported from ${site.name}: ${summary.created} new, ${summary.updated} updated, ${summary.skipped} skipped, ` +
      `${summary.failedPages} page(s) failed, ${summary.blockedPages} disallowed by robots.txt`,
  );
  return summary;
}

function save(
  events: SqliteEventRepository,
  db: Database,
  site: ListingSite,
  scraped: ScrapedEvent,
  category: EventCategory,
  now: Date,
): 'created' | 'updated' | 'skipped' {
  const url = scraped.url as string;
  const venue = scraped.venue ?? scraped.city;
  if (scraped.offers.length === 0 || !venue) return 'skipped';
  const ticketTypes = ticketTypesFrom(scraped.offers, demoSeatsFor(url));

  const details = {
    name: shorten(scraped.name, 150),
    venue: shorten(venue, 150),
    city: scraped.city ? shorten(scraped.city, 80) : null,
    startsAt: scraped.startsAt,
    endsAt: scraped.endsAt,
    imageUrl: scraped.imageUrl && /^https:\/\//.test(scraped.imageUrl) && scraped.imageUrl.length <= 500 ? scraped.imageUrl : null,
    description: scraped.description,
  };
  const timestamp = now.toISOString();

  return inTransaction(db, () => {
    const existing = events.findBySourceUrl(url);
    if (existing) {
      events.update(existing.id, { ...details, updatedAt: timestamp });
      // Prices follow the listing; seats (and bookings) stay as they are here. New types are added.
      for (const type of ticketTypes) {
        const match = existing.ticketTypes.find((current) => current.name.toLowerCase() === type.name.toLowerCase());
        if (match) events.updateTicketType(match.id, { priceCents: type.priceCents });
        else if (existing.ticketTypes.length < MAX_TICKET_TYPES) events.addTicketType(existing.id, type);
      }
      return 'updated';
    }
    events.create({
      ...details,
      code: availableCode(events, details.name, url),
      category,
      ticketTypes,
      source: { name: site.name, url },
      createdAt: timestamp,
      updatedAt: timestamp,
    } satisfies NewEvent);
    return 'created';
  });
}

function availableCode(events: SqliteEventRepository, name: string, url: string): string {
  for (let attempt = 0; ; attempt += 1) {
    const code = codeFor(name, url, attempt);
    if (!events.findByCode(code)) return code;
  }
}
