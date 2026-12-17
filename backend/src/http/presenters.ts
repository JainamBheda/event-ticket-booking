import { shareOf, type BookingDetails } from '../domain/booking';
import type { Event } from '../domain/event';
import type { HoldDetails } from '../domain/hold';
import { fromCents } from '../domain/money';
import type { PlatformTransaction, WalletTransaction, WalletTransactionType } from '../domain/wallet';
import { toCsv } from './csv';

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

const PLATFORM_LEDGER_CSV_HEADER = [
  'Transaction ID',
  'Date (UTC)',
  'Type',
  'Customer',
  'Email',
  'Booking ID',
  'Description',
  'Amount (INR)',
] as const;

const TRANSACTION_TYPE_LABELS: Record<WalletTransactionType, string> = {
  top_up: 'Top-up',
  payment: 'Payment',
  refund: 'Refund',
};

/**
 * The platform's payments and refunds as a CSV file for spreadsheets. Like the JSON view, amounts are from
 * the platform's side (payments positive, refunds negative), as plain numbers in rupees.
 */
export function presentPlatformLedgerCsv(transactions: readonly PlatformTransaction[]): string {
  return toCsv(
    PLATFORM_LEDGER_CSV_HEADER,
    transactions.map((transaction) => [
      transaction.id,
      // "2030-01-01 10:00:00": a date-time every spreadsheet recognises.
      new Date(transaction.createdAt).toISOString().slice(0, 19).replace('T', ' '),
      TRANSACTION_TYPE_LABELS[transaction.type],
      transaction.user.name,
      transaction.user.email,
      transaction.bookingId,
      transaction.description,
      fromCents(-transaction.amountCents),
    ]),
  );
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
    ticketType:
      booking.ticketTypeId !== null ? { id: booking.ticketTypeId, name: booking.ticketTypeName ?? 'General' } : null,
    tickets: booking.tickets,
    unitPrice: fromCents(booking.unitPriceCents),
    totalPrice: fromCents(booking.totalPriceCents),
    status: booking.status,
    bookedAt: booking.bookedAt,
    cancelledAt: booking.cancelledAt,
    canCancel: booking.canCancel,
    cancellation: {
      // What cancelling now would give back (0 when it can't be cancelled).
      refundPercent: booking.cancellation.refundPercent,
      refundAmount: fromCents(shareOf(booking.totalPriceCents, booking.cancellation.refundPercent)),
      fullRefundUntil: booking.cancellation.fullRefundUntil,
      closesAt: booking.cancellation.closesAt,
    },
    event: booking.event,
  };
}

/** Shapes a seat hold for its customer. */
export function presentHold(hold: HoldDetails) {
  return {
    id: hold.id,
    eventId: hold.eventId,
    ticketType: { id: hold.ticketTypeId, name: hold.ticketTypeName },
    tickets: hold.tickets,
    unitPrice: fromCents(hold.unitPriceCents),
    totalPrice: fromCents(hold.unitPriceCents * hold.tickets),
    status: hold.status,
    createdAt: hold.createdAt,
    expiresAt: hold.expiresAt,
    event: hold.event,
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
    ticketTypes: event.ticketTypes.map((type) => ({
      id: type.id,
      name: type.name,
      price: fromCents(type.priceCents),
      seatsAvailable: type.seatsAvailable,
    })),
    description: event.description,
    imageUrl: event.imageUrl,
    city: event.city,
    endsAt: event.endsAt,
    source: event.source,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}
