import type { Database } from '../db/database';
import type { HoldStatus, SeatHold } from '../domain/hold';

export type NewSeatHold = Omit<SeatHold, 'id' | 'status' | 'bookingId'>;

/** Persistence operations for seat holds. */
export interface HoldRepository {
  create(hold: NewSeatHold): SeatHold;
  findById(id: number): SeatHold | undefined;
  /** The user's active holds for an event. */
  findActive(userId: number, eventId: number): SeatHold[];
  /** Active holds whose time ran out at or before `nowIso`. */
  findExpired(nowIso: string): SeatHold[];
  /** Tickets the user is holding for the event (active holds). */
  ticketsHeldBy(userId: number, eventId: number): number;
  /**
   * Closes an active hold with its outcome. Conditional, so two requests can never both close
   * the same hold: returns false if it was no longer active.
   */
  close(id: number, status: Exclude<HoldStatus, 'active'>, bookingId?: number): boolean;
}

interface HoldRow {
  id: number;
  user_id: number;
  event_id: number;
  ticket_type_id: number;
  tickets: number;
  unit_price_cents: number;
  status: HoldStatus;
  booking_id: number | null;
  created_at: string;
  expires_at: string;
}

function toHold(row: HoldRow): SeatHold {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    ticketTypeId: row.ticket_type_id,
    tickets: row.tickets,
    unitPriceCents: row.unit_price_cents,
    status: row.status,
    bookingId: row.booking_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export class SqliteHoldRepository implements HoldRepository {
  constructor(private readonly db: Database) {}

  create(hold: NewSeatHold): SeatHold {
    const result = this.db
      .prepare(
        `INSERT INTO seat_holds (user_id, event_id, ticket_type_id, tickets, unit_price_cents, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        hold.userId,
        hold.eventId,
        hold.ticketTypeId,
        hold.tickets,
        hold.unitPriceCents,
        hold.createdAt,
        hold.expiresAt,
      );
    return { id: Number(result.lastInsertRowid), status: 'active', bookingId: null, ...hold };
  }

  findById(id: number): SeatHold | undefined {
    const row = this.db.prepare('SELECT * FROM seat_holds WHERE id = ?').get(id) as HoldRow | undefined;
    return row ? toHold(row) : undefined;
  }

  findActive(userId: number, eventId: number): SeatHold[] {
    const rows = this.db
      .prepare("SELECT * FROM seat_holds WHERE user_id = ? AND event_id = ? AND status = 'active'")
      .all(userId, eventId) as unknown as HoldRow[];
    return rows.map(toHold);
  }

  findExpired(nowIso: string): SeatHold[] {
    const rows = this.db
      .prepare("SELECT * FROM seat_holds WHERE status = 'active' AND expires_at <= ? ORDER BY id")
      .all(nowIso) as unknown as HoldRow[];
    return rows.map(toHold);
  }

  ticketsHeldBy(userId: number, eventId: number): number {
    const row = this.db
      .prepare(
        "SELECT COALESCE(SUM(tickets), 0) AS tickets FROM seat_holds WHERE user_id = ? AND event_id = ? AND status = 'active'",
      )
      .get(userId, eventId) as { tickets: number };
    return row.tickets;
  }

  close(id: number, status: Exclude<HoldStatus, 'active'>, bookingId?: number): boolean {
    const result = this.db
      .prepare("UPDATE seat_holds SET status = ?, booking_id = ? WHERE id = ? AND status = 'active'")
      .run(status, bookingId ?? null, id);
    return result.changes > 0;
  }
}
