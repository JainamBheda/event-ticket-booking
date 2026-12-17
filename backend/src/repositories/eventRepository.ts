import type { Database } from '../db/database';
import type { Event, EventCategory } from '../domain/event';

export type NewEvent = Omit<Event, 'id'>;

/** Editable details of an event (seats change through dedicated operations). */
export type EventChanges = Partial<
  Pick<
    Event,
    'code' | 'name' | 'venue' | 'category' | 'startsAt' | 'priceCents' | 'description' | 'imageUrl' | 'city' | 'endsAt'
  >
> & { updatedAt: string };

/** Maps editable fields to their column names. */
const CHANGE_COLUMNS: Record<keyof EventChanges, string> = {
  code: 'code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  startsAt: 'starts_at',
  priceCents: 'price_cents',
  description: 'description',
  imageUrl: 'image_url',
  city: 'city',
  endsAt: 'ends_at',
  updatedAt: 'updated_at',
};

/** A city with upcoming events, for browsing by city. */
export interface CityCount {
  city: string;
  events: number;
}

/** Optional search criteria; every given criterion must match. */
export interface EventSearchCriteria {
  name?: string;
  venue?: string;
  /** Exact city, case-insensitive. */
  city?: string;
  category?: EventCategory;
  /** Inclusive ISO date-time bounds on the start time. */
  from?: string;
  to?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
}

/** Escapes LIKE wildcards so user text is matched literally, then wraps it for "contains". */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** Persistence operations for events. */
export interface EventRepository {
  findById(id: number): Event | undefined;
  findByCode(code: string): Event | undefined;
  /** The event imported from this listing URL, if any. */
  findBySourceUrl(url: string): Event | undefined;
  /** Upcoming events (after `nowIso`) matching all criteria, soonest first. */
  searchUpcoming(criteria: EventSearchCriteria, nowIso: string): Event[];
  /** Cities that have upcoming events, busiest first. */
  upcomingCities(nowIso: string): CityCount[];
  create(event: NewEvent): Event;
  update(id: number, changes: EventChanges): Event | undefined;
  delete(id: number): boolean;
  /**
   * Atomically takes `count` seats if at least that many are left.
   * Returns false (and changes nothing) when there aren't enough seats.
   */
  reserveSeats(id: number, count: number): boolean;
  /** Adds `count` seats back (cancellation) or on top (admin). Returns false if the event is missing. */
  increaseSeats(id: number, count: number): boolean;
}

interface EventRow {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  starts_at: string;
  price_cents: number;
  seats_available: number;
  description: string | null;
  image_url: string | null;
  city: string | null;
  ends_at: string | null;
  source_name: string | null;
  source_url: string | null;
  created_at: string;
  updated_at: string;
}

export function toEvent(row: EventRow): Event {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.starts_at,
    priceCents: row.price_cents,
    seatsAvailable: row.seats_available,
    description: row.description,
    imageUrl: row.image_url,
    city: row.city,
    endsAt: row.ends_at,
    source: row.source_name && row.source_url ? { name: row.source_name, url: row.source_url } : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteEventRepository implements EventRepository {
  constructor(private readonly db: Database) {}

  findById(id: number): Event | undefined {
    const row = this.db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow | undefined;
    return row ? toEvent(row) : undefined;
  }

  findByCode(code: string): Event | undefined {
    const row = this.db.prepare('SELECT * FROM events WHERE code = ?').get(code) as
      | EventRow
      | undefined;
    return row ? toEvent(row) : undefined;
  }

  findBySourceUrl(url: string): Event | undefined {
    const row = this.db.prepare('SELECT * FROM events WHERE source_url = ?').get(url) as EventRow | undefined;
    return row ? toEvent(row) : undefined;
  }

  upcomingCities(nowIso: string): CityCount[] {
    // "mumbai" and "Mumbai" are one city; MIN picks the capitalised spelling to show.
    return this.db
      .prepare(
        `SELECT MIN(city) AS city, COUNT(*) AS events
           FROM events
          WHERE starts_at > ? AND city IS NOT NULL AND TRIM(city) <> ''
          GROUP BY city COLLATE NOCASE
          ORDER BY events DESC, city ASC`,
      )
      .all(nowIso) as unknown as CityCount[];
  }

  searchUpcoming(criteria: EventSearchCriteria, nowIso: string): Event[] {
    const clauses = ['starts_at > ?'];
    const params: (string | number)[] = [nowIso];

    if (criteria.name) {
      clauses.push("name LIKE ? ESCAPE '\\'");
      params.push(containsPattern(criteria.name));
    }
    if (criteria.venue) {
      clauses.push("venue LIKE ? ESCAPE '\\'");
      params.push(containsPattern(criteria.venue));
    }
    if (criteria.city) {
      clauses.push('city = ? COLLATE NOCASE');
      params.push(criteria.city);
    }
    if (criteria.category) {
      clauses.push('category = ?');
      params.push(criteria.category);
    }
    if (criteria.from) {
      clauses.push('starts_at >= ?');
      params.push(criteria.from);
    }
    if (criteria.to) {
      clauses.push('starts_at <= ?');
      params.push(criteria.to);
    }
    if (criteria.minPriceCents !== undefined) {
      clauses.push('price_cents >= ?');
      params.push(criteria.minPriceCents);
    }
    if (criteria.maxPriceCents !== undefined) {
      clauses.push('price_cents <= ?');
      params.push(criteria.maxPriceCents);
    }

    const rows = this.db
      .prepare(`SELECT * FROM events WHERE ${clauses.join(' AND ')} ORDER BY starts_at ASC, id ASC`)
      .all(...params) as unknown as EventRow[];
    return rows.map(toEvent);
  }

  create(event: NewEvent): Event {
    const result = this.db
      .prepare(
        `INSERT INTO events
           (code, name, venue, category, starts_at, price_cents, seats_available,
            description, image_url, city, ends_at, source_name, source_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.code,
        event.name,
        event.venue,
        event.category,
        event.startsAt,
        event.priceCents,
        event.seatsAvailable,
        event.description,
        event.imageUrl,
        event.city,
        event.endsAt,
        event.source?.name ?? null,
        event.source?.url ?? null,
        event.createdAt,
        event.updatedAt,
      );
    return { id: Number(result.lastInsertRowid), ...event };
  }

  update(id: number, changes: EventChanges): Event | undefined {
    const fields = (Object.keys(changes) as (keyof EventChanges)[]).filter(
      (field) => changes[field] !== undefined,
    );
    const assignments = fields.map((field) => `${CHANGE_COLUMNS[field]} = ?`).join(', ');
    const values = fields.map((field) => changes[field] as string | number | null);

    this.db.prepare(`UPDATE events SET ${assignments} WHERE id = ?`).run(...values, id);
    return this.findById(id);
  }

  delete(id: number): boolean {
    return this.db.prepare('DELETE FROM events WHERE id = ?').run(id).changes > 0;
  }

  reserveSeats(id: number, count: number): boolean {
    // The WHERE clause makes check-and-decrement a single atomic statement,
    // so concurrent bookings can never oversell.
    const result = this.db
      .prepare(
        'UPDATE events SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?',
      )
      .run(count, id, count);
    return result.changes > 0;
  }

  increaseSeats(id: number, count: number): boolean {
    const result = this.db
      .prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?')
      .run(count, id);
    return result.changes > 0;
  }
}
