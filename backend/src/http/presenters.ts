import type { BookingDetails } from '../domain/booking';
import type { Event } from '../domain/event';
import { fromCents } from '../domain/money';
import type { PlatformTransaction, WalletTransaction } from '../domain/wallet';

/**
 * Shapes a payment or refund for the admin. The amount is from the platform's side:
 * positive when money comes in (payment), negative when it goes out (refund).
 */
export function presentPlatformTransaction(transaction: PlatformTransaction) {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: fromCents(-transaction.amountCents),
    description: transaction.description,
    bookingId: transaction.bookingId,
    createdAt: transaction.createdAt,
    user: transaction.user,
  };
}

/** Shapes a wallet ledger entry for the API (amounts in rupees, signed from the user's side). */
export function presentWalletTransaction(transaction: WalletTransaction) {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: fromCents(transaction.amountCents),
    balanceAfter: fromCents(transaction.balanceAfterCents),
    description: transaction.description,
    bookingId: transaction.bookingId,
    createdAt: transaction.createdAt,
  };
}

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
