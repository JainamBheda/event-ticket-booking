import { describe, expect, it } from 'vitest';
import { extractEvents } from '../../src/importers/schemaOrg';

function page(...blocks: unknown[]): string {
  return `<html><head>${blocks
    .map((block) => `<script type="application/ld+json">${typeof block === 'string' ? block : JSON.stringify(block)}</script>`)
    .join('\n')}</head><body>ignored</body></html>`;
}

const concert = {
  '@context': 'https://schema.org',
  '@type': 'MusicEvent',
  name: 'Rock &amp; Roll Night ',
  url: 'https://tickets.example/events/rock-buy-tickets',
  startDate: '2030-02-01T13:30:00.000Z',
  endDate: '2030-02-01T16:30:00.000Z',
  description: '<p>Loud   music,\n all night.</p>',
  image: ['https://cdn.example/vertical.jpg', 'https://cdn.example/event_cover_image_horizontal/1.jpg'],
  location: {
    '@type': 'Place',
    name: 'NSCI Dome',
    address: { '@type': 'PostalAddress', addressLocality: 'Mumbai', addressCountry: 'IN' },
  },
  offers: {
    '@type': 'AggregateOffer',
    lowPrice: 499,
    priceCurrency: 'INR',
    offers: [
      { '@type': 'Offer', name: 'Gold ', price: 999, priceCurrency: 'INR' },
      { '@type': 'Offer', name: 'Silver', price: '499', priceCurrency: 'INR' },
      { '@type': 'Offer', name: 'Silver', price: '499', priceCurrency: 'INR' },
    ],
  },
};

describe('extractEvents (schema.org JSON-LD)', () => {
  it('reads an event with its venue, city, poster, description and ticket options', () => {
    expect(extractEvents(page(concert))).toEqual([
      {
        name: 'Rock & Roll Night',
        url: 'https://tickets.example/events/rock-buy-tickets',
        startsAt: '2030-02-01T13:30:00.000Z',
        endsAt: '2030-02-01T16:30:00.000Z',
        venue: 'NSCI Dome',
        city: 'Mumbai',
        imageUrl: 'https://cdn.example/event_cover_image_horizontal/1.jpg',
        description: 'Loud music, all night.',
        offers: [
          { name: 'Silver', priceCents: 49900 },
          { name: 'Gold', priceCents: 99900 },
        ],
      },
    ]);
  });

  it('finds events in arrays, @graph and item lists, once each', () => {
    const html = page(
      [{ '@type': 'Organization', name: 'Site' }, concert],
      { '@graph': [{ ...concert, startDate: '2030-03-01T10:00:00Z' }] },
      { '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', item: concert }] },
    );

    expect(extractEvents(html).map((event) => event.startsAt)).toEqual([
      '2030-02-01T13:30:00.000Z',
      '2030-03-01T10:00:00.000Z',
    ]);
  });

  it('treats a start time without a timezone as Indian time', () => {
    const [event] = extractEvents(page({ ...concert, startDate: '2030-02-01T19:00', endDate: undefined }));

    expect(event.startsAt).toBe('2030-02-01T13:30:00.000Z');
    expect(event.endsAt).toBeNull();
  });

  it('keeps a single offer, and the low price of an aggregate offer with no list', () => {
    const single = { ...concert, offers: { '@type': 'Offer', price: '4200', priceCurrency: 'INR' } };
    const range = { ...concert, offers: { '@type': 'AggregateOffer', lowPrice: 300, highPrice: 800 } };

    expect(extractEvents(page(single))[0].offers).toEqual([{ name: null, priceCents: 420000 }]);
    expect(extractEvents(page(range))[0].offers).toEqual([{ name: null, priceCents: 30000 }]);
  });

  it('ignores prices in other currencies', () => {
    const dollars = { ...concert, offers: { '@type': 'Offer', price: 20, priceCurrency: 'USD' } };

    expect(extractEvents(page(dollars))[0].offers).toEqual([]);
  });

  it.each([
    ['only a date, no time', { startDate: '2030-02-01' }],
    ['cancelled', { eventStatus: 'https://schema.org/EventCancelled' }],
    ['online only', { eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode' }],
    ['held in a virtual place', { location: { '@type': 'VirtualPlace', url: 'https://meet.example' } }],
    ['missing a name', { name: '  ' }],
  ])('skips an event that is %s', (_case, change) => {
    expect(extractEvents(page({ ...concert, ...change }))).toEqual([]);
  });

  it('skips malformed blocks and drops an end time that is not after the start', () => {
    const html = page('{ not json', { ...concert, endDate: '2030-02-01T10:00:00Z' });

    expect(extractEvents(html)).toMatchObject([{ name: 'Rock & Roll Night', endsAt: null }]);
  });

  it('shortens a very long description', () => {
    const [event] = extractEvents(page({ ...concert, description: 'word '.repeat(1000) }));

    expect(event.description).toHaveLength(2000);
    expect(event.description?.endsWith('…')).toBe(true);
  });
});
