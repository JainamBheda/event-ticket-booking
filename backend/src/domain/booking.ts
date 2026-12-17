import type { Event } from './event';
import { hasStarted } from './event';

export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Most tickets in one booking. */
export const MAX_TICKETS_PER_BOOKING = 10;
/** Most tickets one customer can hold for one event, across bookings (stops one buyer taking every seat). */
export const MAX_TICKETS_PER_CUSTOMER = 10;

/** A stored booking. Prices are copied from the event at booking time, in cents. */
export interface Booking {
  id: number;
  userId: number;
  eventId: number;
  /** null only if the ticket type was removed later. */
  ticketTypeId: number | null;
  /** The type's name when booked. */
  ticketTypeName: string | null;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

/** The event details shown alongside a booking. */
export type EventSummary = Pick<Event, 'id' | 'code' | 'name' | 'venue' | 'category' | 'startsAt'>;

export interface BookingWithEvent extends Booking {
  event: EventSummary;
}

/**
 * Cancellation policy, as at most real venues:
 * - a full refund up to 48 hours before the event;
 * - half the price back from then until 2 hours before;
 * - in the last 2 hours (and once it has started) bookings can no longer be cancelled.
 * When the organiser cancels (deletes) the event, everyone gets everything back.
 */
export const FULL_REFUND_HOURS = 48;
export const LATE_REFUND_PERCENT = 50;
export const CANCELLATION_CUTOFF_HOURS = 2;

const HOUR_MS = 60 * 60 * 1000;

/** What cancelling a booking gives back, and until when. */
export interface CancellationTerms {
  /** Share of the price refunded if cancelled now: 100, 50, or 0 when cancelling is closed. */
  refundPercent: number;
  /** Cancel before this for a full refund. */
  fullRefundUntil: string;
  /** Cancelling closes at this time. */
  closesAt: string;
}

export function cancellationTerms(startsAt: string, now: Date): CancellationTerms {
  const start = new Date(startsAt).getTime();
  const fullRefundUntil = start - FULL_REFUND_HOURS * HOUR_MS;
  const closesAt = start - CANCELLATION_CUTOFF_HOURS * HOUR_MS;
  const at = now.getTime();
  return {
    refundPercent: at < fullRefundUntil ? 100 : at < closesAt ? LATE_REFUND_PERCENT : 0,
    fullRefundUntil: new Date(fullRefundUntil).toISOString(),
    closesAt: new Date(closesAt).toISOString(),
  };
}

/** `percent` of `cents`, rounded to the nearest cent. */
export function shareOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}

/** A booking as returned to its owner, including whether (and on what terms) it can still be cancelled. */
export interface BookingDetails extends BookingWithEvent {
  canCancel: boolean;
  cancellation: CancellationTerms;
}

export function summariseEvent(event: Event): EventSummary {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt,
  };
}

/** A booking can be cancelled while it is confirmed, until 2 hours before its event starts. */
export function isCancellable(booking: BookingWithEvent, now: Date): boolean {
  return (
    booking.status === 'confirmed' &&
    !hasStarted(booking.event, now) &&
    cancellationTerms(booking.event.startsAt, now).refundPercent > 0
  );
}
