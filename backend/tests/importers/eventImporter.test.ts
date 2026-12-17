import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from '../../src/db/database';
import type { ListingSite } from '../../src/importers/district';
import { districtSource } from '../../src/importers/district';
import { importEvents, type ImportOptions } from '../../src/importers/eventImporter';
import { FetchError } from '../../src/importers/http';
import { SqliteEventRepository } from '../../src/repositories/eventRepository';

const NOW = new Date('2030-01-01T12:00:00.000Z');
const ORIGIN = 'https://site.example';

const site: ListingSite = {
  name: 'Example Tickets',
  origin: ORIGIN,
  listings: (cities) => cities.flatMap((city) => [{ url: `${ORIGIN}/music-in-${city}`, category: 'concert' as const }]),
  isEventPage: (url) => url.startsWith(`${ORIGIN}/events/`),
};

function jsonLd(...events: object[]): string {
  return `<script type="application/ld+json">${JSON.stringify(events)}</script>`;
}

function event(slug: string, overrides: object = {}) {
  return {
    '@type': 'Event',
    name: `Show ${slug}`,
    url: `${ORIGIN}/events/${slug}`,
    startDate: '2030-02-01T13:30:00Z',
    location: { '@type': 'Place', name: 'Big Arena', address: { addressLocality: 'Mumbai' } },
    image: 'https://cdn.example/poster.jpg',
    offers: { '@type': 'Offer', price: 500, priceCurrency: 'INR' },
    ...overrides,
  };
}

describe('importEvents', () => {
  let db: Database;
  let pages: Map<string, string | number>;
  let requested: string[];
  let pauses: number[];

  beforeEach(() => {
    db = openDatabase(':memory:');
    pages = new Map<string, string | number>([[`${ORIGIN}/robots.txt`, 'User-agent: *\nDisallow: /blocked']]);
    requested = [];
    pauses = [];
  });

  function run(overrides: Partial<ImportOptions> = {}) {
    return importEvents(db, {
      site,
      cities: ['mumbai'],
      perListing: 5,
      now: () => NOW,
      delayMs: 1000,
      sleep: async (ms) => {
        pauses.push(ms);
      },
      fetchText: async (url) => {
        requested.push(url);
        const page = pages.get(url);
        if (page === undefined) throw new FetchError(404, url);
        if (typeof page === 'number') throw new FetchError(page, url);
        return page;
      },
      ...overrides,
    });
  }

  const allEvents = () => new SqliteEventRepository(db).searchUpcoming({}, NOW.toISOString());

  it('creates events from the listing, using details from each event page', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a')));
    pages.set(
      `${ORIGIN}/events/a`,
      jsonLd(
        event('a', {
          startDate: '2030-02-02T13:30:00Z',
          endDate: '2030-02-02T16:00:00Z',
          description: 'Full line-up inside.',
          offers: {
            '@type': 'AggregateOffer',
            offers: [
              { '@type': 'Offer', name: 'VIP', price: 2000, priceCurrency: 'INR' },
              { '@type': 'Offer', name: 'Floor', price: 750, priceCurrency: 'INR' },
            ],
          },
        }),
        event('a', { startDate: '2030-02-01T13:30:00Z' }),
        event('a', { startDate: '2029-12-01T13:30:00Z' }),
      ),
    );

    const summary = await run();

    expect(summary).toEqual({ created: 1, updated: 0, skipped: 0, failedPages: 0, blockedPages: 0 });
    const [saved] = allEvents();
    expect(saved).toMatchObject({
      name: 'Show a',
      venue: 'Big Arena',
      city: 'Mumbai',
      category: 'concert',
      // The next upcoming show on the event page
      startsAt: '2030-02-01T13:30:00.000Z',
      imageUrl: 'https://cdn.example/poster.jpg',
      priceCents: 50000,
      source: { name: 'Example Tickets', url: `${ORIGIN}/events/a` },
    });
    expect(saved.code).toMatch(/^SHOW-A-[A-Z0-9]{1,4}$/);
    expect(saved.seatsAvailable).toBeGreaterThanOrEqual(60);
    expect(saved.seatsAvailable).toBeLessThanOrEqual(400);
  });

  it("turns the listing's named prices into ticket types sharing the demo seats", async () => {
    const tiers = {
      '@type': 'AggregateOffer',
      offers: [
        { '@type': 'Offer', name: 'Diamond', price: 800, priceCurrency: 'INR' },
        { '@type': 'Offer', name: 'Silver', price: 300, priceCurrency: 'INR' },
        { '@type': 'Offer', name: 'Gold ', price: 499, priceCurrency: 'INR' },
      ],
    };
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a')));
    pages.set(`${ORIGIN}/events/a`, jsonLd(event('a', { offers: tiers })));

    await run();

    const [saved] = allEvents();
    expect(saved.ticketTypes.map((type) => [type.name, type.priceCents])).toEqual([
      ['Silver', 30000],
      ['Gold', 49900],
      ['Diamond', 80000],
    ]);
    const seats = saved.ticketTypes.map((type) => type.seatsAvailable);
    expect(seats[0]).toBeGreaterThan(seats[2]);
    expect(seats.reduce((sum, count) => sum + count, 0)).toBe(saved.seatsAvailable);
    expect(saved.priceCents).toBe(30000);

    // A later import follows price changes and adds new types, keeping the seats.
    pages.set(
      `${ORIGIN}/events/a`,
      jsonLd(event('a', { offers: { ...tiers, offers: [...tiers.offers.slice(1), { '@type': 'Offer', name: 'Diamond', price: 900, priceCurrency: 'INR' }, { '@type': 'Offer', name: 'Platinum', price: 1500, priceCurrency: 'INR' }] } })),
    );
    await run();

    const [again] = allEvents();
    expect(again.ticketTypes.map((type) => [type.name, type.priceCents])).toEqual([
      ['Silver', 30000],
      ['Gold', 49900],
      ['Diamond', 90000],
      ['Platinum', 150000],
    ]);
    expect(again.ticketTypes[2].seatsAvailable).toBe(seats[2]);
  });

  it('waits between requests and reads robots.txt first', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a'), event('b')));

    await run();

    expect(requested).toEqual([
      `${ORIGIN}/robots.txt`,
      `${ORIGIN}/music-in-mumbai`,
      `${ORIGIN}/events/a`,
      `${ORIGIN}/events/b`,
    ]);
    expect(pauses).toEqual([1000, 1000, 1000]);
  });

  it('updates events it imported before instead of duplicating them, keeping their seats', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a')));
    await run();
    const [first] = allEvents();
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a', { name: 'Show a (new date)', startDate: '2030-03-01T10:00:00Z' })));

    const summary = await run();

    expect(summary).toMatchObject({ created: 0, updated: 1 });
    expect(allEvents()).toEqual([
      expect.objectContaining({
        id: first.id,
        code: first.code,
        name: 'Show a (new date)',
        startsAt: '2030-03-01T10:00:00.000Z',
        seatsAvailable: first.seatsAvailable,
      }),
    ]);
  });

  it('takes at most `perListing` new events per listing, skipping past ones, other pages and duplicates', async () => {
    pages.set(
      `${ORIGIN}/music-in-mumbai`,
      jsonLd(
        event('past', { startDate: '2029-12-01T10:00:00Z' }),
        { ...event('artist'), url: `${ORIGIN}/artists/someone` },
        event('a'),
        event('b'),
        event('c'),
      ),
    );
    pages.set(`${ORIGIN}/music-in-pune`, jsonLd(event('a'), event('d')));

    await run({ cities: ['mumbai', 'pune'], perListing: 2 });

    expect(allEvents().map((saved) => saved.name).sort()).toEqual(['Show a', 'Show b', 'Show d']);
  });

  it('skips events without a rupee price', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a', { offers: undefined })));

    const summary = await run();

    expect(summary.skipped).toBe(1);
    expect(allEvents()).toEqual([]);
  });

  it('does not fetch pages that robots.txt disallows', async () => {
    pages.set(`${ORIGIN}/robots.txt`, 'User-agent: *\nDisallow: /events/');
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a')));

    const summary = await run();

    expect(requested).not.toContain(`${ORIGIN}/events/a`);
    expect(summary).toMatchObject({ created: 1, blockedPages: 1 });
  });

  it('imports nothing when robots.txt cannot be read, and everything allowed when it is missing', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a')));
    pages.set(`${ORIGIN}/robots.txt`, 503);

    expect(await run()).toMatchObject({ created: 0, blockedPages: 1 });

    pages.delete(`${ORIGIN}/robots.txt`);
    expect(await run()).toMatchObject({ created: 1 });
  });

  it('carries on when a page fails, using the listing when the event page is unavailable', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a')));
    pages.set(`${ORIGIN}/events/a`, 500);
    const messages: string[] = [];

    const summary = await run({ cities: ['mumbai', 'pune'], log: (message) => messages.push(message) });

    expect(summary).toMatchObject({ created: 1, failedPages: 2 });
    expect(messages.some((message) => message.includes('music-in-pune'))).toBe(true);
  });

  it('gives two events with the same name different codes', async () => {
    pages.set(`${ORIGIN}/music-in-mumbai`, jsonLd(event('a', { name: 'Same' }), event('b', { name: 'Same' })));

    await run();

    const codes = allEvents().map((saved) => saved.code);
    expect(new Set(codes).size).toBe(2);
  });
});

describe('districtSource', () => {
  it('reads each category page for each city', () => {
    const listings = districtSource.listings(['Mumbai', ' new delhi ']);

    expect(listings).toHaveLength(12);
    expect(listings[0]).toEqual({
      url: 'https://www.district.in/events/music-in-mumbai-book-tickets',
      category: 'concert',
    });
    expect(listings.map((listing) => listing.url)).toContain(
      'https://www.district.in/events/comedy-shows-in-new-delhi-book-tickets',
    );
  });

  it('recognises event pages', () => {
    expect(districtSource.isEventPage('https://www.district.in/events/olympian-circus-2026-buy-tickets')).toBe(true);
    expect(districtSource.isEventPage('https://www.district.in/events/sonu-nigam/artist')).toBe(false);
  });
});
