import type { Database } from '../db/database';
import type { Event, EventCategory } from '../domain/event';

export type NewEvent = Omit<Event, 'id'>;

/** Editable details of an event (seats change through dedicated operations). */
export type EventChanges = Partial<
  Pick<Event, 'code' | 'name' | 'venue' | 'category' | 'startsAt' | 'priceCents'>
> & { updatedAt: string };

/** Maps editable fields to their column names. */
const CHANGE_COLUMNS: Record<keyof EventChanges, string> = {
  code: 'code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  startsAt: 'starts_at',
  priceCents: 'price_cents',
  updatedAt: 'updated_at',
};

/** Persistence operations for events. */
export interface EventRepository {
  findById(id: number): Event | undefined;
  findByCode(code: string): Event | undefined;
  /** Events starting strictly after `nowIso`, soonest first. */
  findUpcoming(nowIso: string): Event[];
  create(event: NewEvent): Event;
  update(id: number, changes: EventChanges): Event | undefined;
  delete(id: number): boolean;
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

  findUpcoming(nowIso: string): Event[] {
    const rows = this.db
      .prepare('SELECT * FROM events WHERE starts_at > ? ORDER BY starts_at ASC, id ASC')
      .all(nowIso) as unknown as EventRow[];
    return rows.map(toEvent);
  }

  create(event: NewEvent): Event {
    const result = this.db
      .prepare(
        `INSERT INTO events
           (code, name, venue, category, starts_at, price_cents, seats_available, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.code,
        event.name,
        event.venue,
        event.category,
        event.startsAt,
        event.priceCents,
        event.seatsAvailable,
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
    const values = fields.map((field) => changes[field] as string | number);

    this.db.prepare(`UPDATE events SET ${assignments} WHERE id = ?`).run(...values, id);
    return this.findById(id);
  }

  delete(id: number): boolean {
    return this.db.prepare('DELETE FROM events WHERE id = ?').run(id).changes > 0;
  }
}
