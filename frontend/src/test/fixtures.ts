import type { Booking, EventItem, WalletTransaction } from '../api/types';

let sequence = 0;

/** A valid upcoming event (relative to 2030-01-01); override any field. */
export function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  sequence += 1;
  return {
    id: sequence,
    code: `EVT-${sequence}`,
    name: `Sample Event ${sequence}`,
    venue: 'City Arena',
    category: 'concert',
    startsAt: '2030-02-01T18:30:00.000Z',
    price: 1499,
    seatsAvailable: 100,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/** A confirmed, cancellable booking; override any field. */
export function makeBooking(overrides: Partial<Booking> = {}): Booking {
  sequence += 1;
  const event = makeEvent();
  return {
    id: sequence,
    userId: 1,
    eventId: event.id,
    tickets: 2,
    unitPrice: 1499,
    totalPrice: 2998,
    status: 'confirmed',
    bookedAt: '2030-01-01T10:00:00.000Z',
    cancelledAt: null,
    canCancel: true,
    event: {
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: event.startsAt,
    },
    ...overrides,
  };
}

/** A wallet ledger entry (top-up by default); override any field. */
export function makeWalletTransaction(overrides: Partial<WalletTransaction> = {}): WalletTransaction {
  sequence += 1;
  return {
    id: sequence,
    type: 'top_up',
    amount: 2000,
    balanceAfter: 2000,
    description: 'Added money to wallet',
    bookingId: null,
    createdAt: '2030-01-01T09:00:00.000Z',
    ...overrides,
  };
}
