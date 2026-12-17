import type { EventCategory } from '../domain/event';

/** A listing page to read, and the category its events belong to here. */
export interface Listing {
  url: string;
  category: EventCategory;
}

/** A site whose public event pages publish schema.org JSON-LD. */
export interface ListingSite {
  name: string;
  origin: string;
  /** Listing pages for these cities (e.g. "mumbai"). */
  listings(cities: readonly string[]): Listing[];
  /** True for an event page on this site (not an artist or venue page). */
  isEventPage(url: string): boolean;
}

/** District (district.in) groups events by category and city; each maps to one of our categories. */
const DISTRICT_CATEGORIES: readonly { slug: string; category: EventCategory }[] = [
  { slug: 'music', category: 'concert' },
  { slug: 'comedy-shows', category: 'comedy' },
  { slug: 'sports-events', category: 'sports' },
  { slug: 'performances', category: 'theatre' },
  { slug: 'conferences', category: 'conference' },
  { slug: 'workshops', category: 'workshop' },
];

const DISTRICT_ORIGIN = 'https://www.district.in';

export function citySlug(city: string): string {
  return city
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const districtSource: ListingSite = {
  name: 'District',
  origin: DISTRICT_ORIGIN,
  listings: (cities) =>
    cities.map(citySlug).filter(Boolean).flatMap((city) =>
      DISTRICT_CATEGORIES.map(({ slug, category }) => ({
        url: `${DISTRICT_ORIGIN}/events/${slug}-in-${city}-book-tickets`,
        category,
      })),
    ),
  isEventPage: (url) => url.startsWith(`${DISTRICT_ORIGIN}/events/`) && url.endsWith('-buy-tickets'),
};
