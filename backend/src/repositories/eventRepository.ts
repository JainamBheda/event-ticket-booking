import { inTransaction, type Database } from '../db/database';
import type { Event, EventCategory, TicketType } from '../domain/event';

export type NewTicketType = Pick<TicketType, 'name' | 'priceCents' | 'seatsAvailable'>;

/** A new event: its price and seat totals come from its ticket types. */
export type NewEvent = Omit<Event, 'id' | 'priceCents' | 'seatsAvailable' | 'ticketTypes'> & {
  ticketTypes: NewTicketType[];
};

/** Editable details of an event (seats change through dedicated operations). */
export type EventChanges = Partial<
  Pick<
    Event,
    'code' | 'name' | 'venue' | 'category' | 'startsAt' | 'description' | 'imageUrl' | 'city' | 'endsAt'
  >
> & { updatedAt: string };

/** Maps editable fields to their column names. */
const CHANGE_COLUMNS: Record<keyof EventChanges, string> = {
  code: 'code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  startsAt: 'starts_at',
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
  findTicketType(id: number): TicketType | undefined;
  addTicketType(eventId: number, type: NewTicketType): TicketType;
  updateTicketType(id: number, changes: Partial<Pick<TicketType, 'name' | 'priceCents'>>): void;
  /**
   * Atomically takes `count` seats of a ticket type if at least that many are left.
   * Returns false (and changes nothing) when there aren't enough seats.
   */
  reserveSeats(ticketTypeId: number, count: number): boolean;
  /** Adds `count` seats back (cancellation) or on top (admin). Returns false if the type is missing. */
  increaseSeats(ticketTypeId: number, count: number): boolean;
}

interface TicketTypeRow {
  id: number;
  event_id: number;
  name: string;
  price_cents: number;
  seats_available: number;
}

function toTicketType(row: TicketTypeRow): TicketType {
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    seatsAvailable: row.seats_available,
  };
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

export function toEvent(row: EventRow, ticketTypes: TicketType[] = []): Event {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.starts_at,
    priceCents: row.price_cents,
    seatsAvailable: row.seats_available,
    ticketTypes,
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

  /** Attaches each event's ticket types, loaded in one query. */
  private withTicketTypes(rows: EventRow[]): Event[] {
    if (rows.length === 0) return [];
    const placeholders = rows.map(() => '?').join(', ');
    const typeRows = this.db
      .prepare(
        `SELECT * FROM ticket_types WHERE event_id IN (${placeholders}) ORDER BY price_cents ASC, position ASC, id ASC`,
      )
      .all(...rows.map((row) => row.id)) as unknown as TicketTypeRow[];
    const byEvent = new Map<number, TicketType[]>();
    for (const typeRow of typeRows) {
      const list = byEvent.get(typeRow.event_id) ?? [];
      list.push(toTicketType(typeRow));
      byEvent.set(typeRow.event_id, list);
    }
    return rows.map((row) => toEvent(row, byEvent.get(row.id) ?? []));
  }

  private findOne(where: string, value: string | number): Event | undefined {
    const row = this.db.prepare(`SELECT * FROM events WHERE ${where} = ?`).get(value) as EventRow | undefined;
    return row ? this.withTicketTypes([row])[0] : undefined;
  }

  findById(id: number): Event | undefined {
    return this.findOne('id', id);
  }

  findByCode(code: string): Event | undefined {
    return this.findOne('code', code);
  }

  findBySourceUrl(url: string): Event | undefined {
    return this.findOne('source_url', url);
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
    return this.withTicketTypes(rows);
  }

  create(event: NewEvent): Event {
    return inTransaction(this.db, () => {
      const id = this.insertEvent(event);
      event.ticketTypes.forEach((type, position) => this.insertTicketType(id, type, position));
      this.syncTotals(id);
      return this.findById(id) as Event;
    });
  }

  private insertEvent(event: NewEvent): number {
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
        Math.min(...event.ticketTypes.map((type) => type.priceCents)),
        event.ticketTypes.reduce((sum, type) => sum + type.seatsAvailable, 0),
        event.description,
        event.imageUrl,
        event.city,
        event.endsAt,
        event.source?.name ?? null,
        event.source?.url ?? null,
        event.createdAt,
        event.updatedAt,
      );
    return Number(result.lastInsertRowid);
  }

  private insertTicketType(eventId: number, type: NewTicketType, position: number): TicketType {
    const result = this.db
      .prepare(
        'INSERT INTO ticket_types (event_id, name, price_cents, seats_available, position) VALUES (?, ?, ?, ?, ?)',
      )
      .run(eventId, type.name, type.priceCents, type.seatsAvailable, position);
    return { id: Number(result.lastInsertRowid), eventId, ...type };
  }

  /** Recomputes the event's cheapest price and seats left from its ticket types. */
  private syncTotals(eventId: number): void {
    this.db
      .prepare(
        `UPDATE events
            SET price_cents = COALESCE((SELECT MIN(price_cents) FROM ticket_types WHERE event_id = ?), price_cents),
                seats_available = COALESCE((SELECT SUM(seats_available) FROM ticket_types WHERE event_id = ?), 0)
          WHERE id = ?`,
      )
      .run(eventId, eventId, eventId);
  }

  findTicketType(id: number): TicketType | undefined {
    const row = this.db.prepare('SELECT * FROM ticket_types WHERE id = ?').get(id) as TicketTypeRow | undefined;
    return row ? toTicketType(row) : undefined;
  }

  addTicketType(eventId: number, type: NewTicketType): TicketType {
    return inTransaction(this.db, () => {
      const { next } = this.db
        .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM ticket_types WHERE event_id = ?')
        .get(eventId) as { next: number };
      const created = this.insertTicketType(eventId, type, next);
      this.syncTotals(eventId);
      return created;
    });
  }

  updateTicketType(id: number, changes: Partial<Pick<TicketType, 'name' | 'priceCents'>>): void {
    inTransaction(this.db, () => {
      const type = this.findTicketType(id);
      if (!type) return;
      this.db
        .prepare('UPDATE ticket_types SET name = ?, price_cents = ? WHERE id = ?')
        .run(changes.name ?? type.name, changes.priceCents ?? type.priceCents, id);
      this.syncTotals(type.eventId);
    });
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

  reserveSeats(ticketTypeId: number, count: number): boolean {
    return inTransaction(this.db, () => {
      // The WHERE clause makes check-and-decrement a single atomic statement,
      // so concurrent bookings can never oversell.
      const result = this.db
        .prepare('UPDATE ticket_types SET seats_available = seats_available - ? WHERE id = ? AND seats_available >= ?')
        .run(count, ticketTypeId, count);
      if (result.changes === 0) return false;
      this.syncTotals((this.findTicketType(ticketTypeId) as TicketType).eventId);
      return true;
    });
  }

  increaseSeats(ticketTypeId: number, count: number): boolean {
    return inTransaction(this.db, () => {
      const result = this.db
        .prepare('UPDATE ticket_types SET seats_available = seats_available + ? WHERE id = ?')
        .run(count, ticketTypeId);
      if (result.changes === 0) return false;
      this.syncTotals((this.findTicketType(ticketTypeId) as TicketType).eventId);
      return true;
    });
  }
}
