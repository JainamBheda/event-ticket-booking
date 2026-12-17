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

/** A booking as returned to its owner, including whether it can still be cancelled. */
export interface BookingDetails extends BookingWithEvent {
  canCancel: boolean;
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

/** A booking can be cancelled while it is confirmed and its event has not started. */
export function isCancellable(booking: BookingWithEvent, now: Date): boolean {
  return booking.status === 'confirmed' && !hasStarted(booking.event, now);
}
