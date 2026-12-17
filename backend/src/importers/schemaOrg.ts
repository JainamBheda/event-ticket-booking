/**
 * Reads events from a web page's schema.org JSON-LD: the structured data event sites publish
 * (in <script type="application/ld+json">) so search engines can show their events. Reading it
 * needs no browser and doesn't depend on the page's layout, which changes far more often.
 */

/** One ticket option, in paise. */
export interface ScrapedOffer {
  name: string | null;
  priceCents: number;
}

/** An event as a page describes it, normalised. Optional details are null when the page leaves them out. */
export interface ScrapedEvent {
  name: string;
  url: string | null;
  /** ISO 8601 UTC. Only events with a start time (not just a date) are kept. */
  startsAt: string;
  endsAt: string | null;
  venue: string | null;
  city: string | null;
  imageUrl: string | null;
  description: string | null;
  /** Ticket options priced in rupees, cheapest first; empty when the page shows no INR price. */
  offers: ScrapedOffer[];
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const JSON_LD_BLOCK = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const HAS_TIME = /T\d{2}:\d{2}/;
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;
/** Listings on Indian sites without a timezone are in Indian time. */
const DEFAULT_ZONE = '+05:30';
const MAX_DESCRIPTION = 2000;

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

/** Decodes the few HTML entities sites leave in JSON-LD text, and tidies whitespace. */
function cleanText(value: Json | undefined): string | null {
  if (typeof value !== 'string') return null;
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) return String.fromCodePoint(parseInt(code.slice(2), 16));
      if (code.startsWith('#')) return String.fromCodePoint(Number(code.slice(1)));
      return ENTITIES[code.toLowerCase()] ?? entity;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return text === '' ? null : text;
}

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asList(value: Json | undefined): Json[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function types(node: JsonObject): string[] {
  return asList(node['@type']).filter((type): type is string => typeof type === 'string');
}

/** Event, MusicEvent, ComedyEvent, SportsEvent, TheaterEvent... */
function isEvent(node: JsonObject): boolean {
  return types(node).some((type) => type.endsWith('Event'));
}

/** Every object in the JSON-LD graph (arrays, @graph, ItemList items and nested values). */
function* walk(value: Json): Generator<JsonObject> {
  if (Array.isArray(value)) {
    for (const item of value) yield* walk(item);
  } else if (isObject(value)) {
    yield value;
    for (const [key, child] of Object.entries(value)) {
      if (key !== '@context') yield* walk(child);
    }
  }
}

function toIso(value: Json | undefined): string | null {
  if (typeof value !== 'string' || !HAS_TIME.test(value)) return null;
  const withZone = HAS_ZONE.test(value) ? value : `${value}${DEFAULT_ZONE}`;
  const date = new Date(withZone);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toPriceCents(value: Json | undefined): number | null {
  const price = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(/,/g, '')) : NaN;
  return Number.isFinite(price) && price >= 0 ? Math.round(price * 100) : null;
}

/** Leaf offers in rupees, cheapest first, without duplicates. */
function offersOf(node: JsonObject): ScrapedOffer[] {
  const found: ScrapedOffer[] = [];
  const visit = (value: Json | undefined, currency: string | null) => {
    for (const offer of asList(value)) {
      if (!isObject(offer)) continue;
      const ownCurrency = typeof offer.priceCurrency === 'string' ? offer.priceCurrency.toUpperCase() : currency;
      if (Array.isArray(offer.offers) || isObject(offer.offers)) {
        visit(offer.offers, ownCurrency);
        continue;
      }
      const priceCents = toPriceCents(offer.price ?? offer.lowPrice);
      if (priceCents === null || (ownCurrency !== null && ownCurrency !== 'INR')) continue;
      found.push({ name: cleanText(offer.name), priceCents });
    }
  };
  visit(node.offers, null);

  // An AggregateOffer may list only its price range.
  if (found.length === 0) {
    for (const offer of asList(node.offers)) {
      if (!isObject(offer)) continue;
      const priceCents = toPriceCents(offer.lowPrice);
      const currency = typeof offer.priceCurrency === 'string' ? offer.priceCurrency.toUpperCase() : 'INR';
      if (priceCents !== null && currency === 'INR') found.push({ name: null, priceCents });
    }
  }

  const unique = new Map(found.map((offer) => [`${offer.name ?? ''}|${offer.priceCents}`, offer]));
  return [...unique.values()].sort((a, b) => a.priceCents - b.priceCents);
}

function imageOf(node: JsonObject): string | null {
  const urls = asList(node.image)
    .map((image) => (isObject(image) ? image.url : image))
    .filter((url): url is string => typeof url === 'string' && /^https?:\/\//i.test(url));
  // Cards are wide, so prefer a landscape poster when the page offers one.
  return urls.find((url) => /horizontal|landscape|wide/i.test(url)) ?? urls[0] ?? null;
}

function placeOf(node: JsonObject): { venue: string | null; city: string | null } | null {
  const place = asList(node.location).find(
    (location): location is JsonObject => isObject(location) && !types(location).includes('VirtualPlace'),
  );
  if (!place) return null;
  const city = isObject(place.address) ? cleanText(place.address.addressLocality) : null;
  return { venue: cleanText(place.name), city };
}

function shorten(text: string | null, max: number): string | null {
  if (text === null || text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Turns one JSON-LD event node into a ScrapedEvent, or null when it can't be booked in person. */
function toScrapedEvent(node: JsonObject): ScrapedEvent | null {
  const name = cleanText(node.name);
  const startsAt = toIso(node.startDate);
  if (!name || !startsAt) return null;

  const status = typeof node.eventStatus === 'string' ? node.eventStatus : '';
  if (/Cancelled|Postponed/i.test(status)) return null;
  const mode = typeof node.eventAttendanceMode === 'string' ? node.eventAttendanceMode : '';
  if (/OnlineEventAttendanceMode/i.test(mode)) return null;

  const place = placeOf(node);
  if (!place) return null;

  const endsAt = toIso(node.endDate);
  return {
    name,
    url: typeof node.url === 'string' ? node.url : null,
    startsAt,
    endsAt: endsAt && endsAt > startsAt ? endsAt : null,
    venue: place.venue,
    city: place.city,
    imageUrl: imageOf(node),
    description: shorten(cleanText(node.description), MAX_DESCRIPTION),
    offers: offersOf(node),
  };
}

/** Every in-person event the page describes in JSON-LD. Malformed blocks are skipped. */
export function extractEvents(html: string): ScrapedEvent[] {
  const events: ScrapedEvent[] = [];
  const seen = new Set<string>();
  for (const [, block] of html.matchAll(JSON_LD_BLOCK)) {
    let data: Json;
    try {
      data = JSON.parse(block.trim()) as Json;
    } catch {
      continue;
    }
    for (const node of walk(data)) {
      if (!isEvent(node)) continue;
      const event = toScrapedEvent(node);
      if (!event) continue;
      const key = `${event.url ?? event.name}|${event.startsAt}`;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push(event);
    }
  }
  return events;
}
