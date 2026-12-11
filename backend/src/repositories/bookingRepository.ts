import type { Database } from '../db/database';
import type { Booking, BookingStatus, BookingWithEvent } from '../domain/booking';
import type { EventCategory } from '../domain/event';

export type NewBooking = Omit<Booking, 'id'>;

/** Persistence operations for bookings. */
export interface BookingRepository {
  create(booking: NewBooking): Booking;
  findById(id: number): BookingWithEvent | undefined;
  /** A user's bookings, newest first. */
  findByUser(userId: number): BookingWithEvent[];
  /** Confirmed (not cancelled) bookings for an event. */
  findConfirmedByEvent(eventId: number): BookingWithEvent[];
  /** Cancels a confirmed booking. Returns false if it was not confirmed (e.g. already cancelled). */
  markCancelled(id: number, cancelledAt: string): boolean;
}

interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  unit_price_cents: number;
  total_price_cents: number;
  status: BookingStatus;
  booked_at: string;
  cancelled_at: string | null;
  event_code: string;
  event_name: string;
  event_venue: string;
  event_category: EventCategory;
  event_starts_at: string;
}

/** Bookings joined with the event details they are shown with. */
const SELECT_WITH_EVENT = `
  SELECT b.*,
         e.code      AS event_code,
         e.name      AS event_name,
         e.venue     AS event_venue,
         e.category  AS event_category,
         e.starts_at AS event_starts_at
    FROM bookings b
    JOIN events e ON e.id = b.event_id`;

function toBookingWithEvent(row: BookingRow): BookingWithEvent {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    unitPriceCents: row.unit_price_cents,
    totalPriceCents: row.total_price_cents,
    status: row.status,
    bookedAt: row.booked_at,
    cancelledAt: row.cancelled_at,
    event: {
      id: row.event_id,
      code: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      startsAt: row.event_starts_at,
    },
  };
}

export class SqliteBookingRepository implements BookingRepository {
  constructor(private readonly db: Database) {}

  create(booking: NewBooking): Booking {
    const result = this.db
      .prepare(
        `INSERT INTO bookings
           (user_id, event_id, tickets, unit_price_cents, total_price_cents, status, booked_at, cancelled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        booking.userId,
        booking.eventId,
        booking.tickets,
        booking.unitPriceCents,
        booking.totalPriceCents,
        booking.status,
        booking.bookedAt,
        booking.cancelledAt,
      );
    return { id: Number(result.lastInsertRowid), ...booking };
  }

  findById(id: number): BookingWithEvent | undefined {
    const row = this.db.prepare(`${SELECT_WITH_EVENT} WHERE b.id = ?`).get(id) as
      | BookingRow
      | undefined;
    return row ? toBookingWithEvent(row) : undefined;
  }

  findByUser(userId: number): BookingWithEvent[] {
    const rows = this.db
      .prepare(`${SELECT_WITH_EVENT} WHERE b.user_id = ? ORDER BY b.booked_at DESC, b.id DESC`)
      .all(userId) as unknown as BookingRow[];
    return rows.map(toBookingWithEvent);
  }

  findConfirmedByEvent(eventId: number): BookingWithEvent[] {
    const rows = this.db
      .prepare(`${SELECT_WITH_EVENT} WHERE b.event_id = ? AND b.status = 'confirmed' ORDER BY b.id`)
      .all(eventId) as unknown as BookingRow[];
    return rows.map(toBookingWithEvent);
  }

  markCancelled(id: number, cancelledAt: string): boolean {
    const result = this.db
      .prepare(
        "UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'confirmed'",
      )
      .run(cancelledAt, id);
    return result.changes > 0;
  }
}
