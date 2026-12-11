import type { BookingDetails } from '../domain/booking';
import type { Event } from '../domain/event';
import { fromCents } from '../domain/money';

/** Shapes a booking for the API, with the event it belongs to. */
export function presentBooking(booking: BookingDetails) {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    tickets: booking.tickets,
    unitPrice: fromCents(booking.unitPriceCents),
    totalPrice: fromCents(booking.totalPriceCents),
    status: booking.status,
    bookedAt: booking.bookedAt,
    cancelledAt: booking.cancelledAt,
    canCancel: booking.canCancel,
    event: booking.event,
  };
}

/** Shapes an event for the API: money goes out as a decimal amount. */
export function presentEvent(event: Event) {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt,
    price: fromCents(event.priceCents),
    seatsAvailable: event.seatsAvailable,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}
