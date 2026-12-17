import type { Booking, EventItem, Revenue, SeatHold, WalletTransaction } from '../api/types';

let sequence = 0;

/** A valid upcoming event (relative to 2030-01-01); override any field. */
export function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  sequence += 1;
  const price = overrides.price ?? 1499;
  const seatsAvailable = overrides.seatsAvailable ?? 100;
  return {
    id: sequence,
    code: `EVT-${sequence}`,
    name: `Sample Event ${sequence}`,
    venue: 'City Arena',
    category: 'concert',
    startsAt: '2030-02-01T18:30:00.000Z',
    price,
    seatsAvailable,
    ticketTypes: [{ id: sequence * 100, name: 'General', price, seatsAvailable }],
    description: null,
    imageUrl: null,
    city: null,
    endsAt: null,
    source: null,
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
    ticketType: { id: event.ticketTypes[0].id, name: 'General' },
    tickets: 2,
    unitPrice: 1499,
    totalPrice: 2998,
    status: 'confirmed',
    bookedAt: '2030-01-01T10:00:00.000Z',
    cancelledAt: null,
    canCancel: true,
    cancellation: {
      refundPercent: 100,
      refundAmount: overrides.totalPrice ?? 2998,
      fullRefundUntil: '2099-01-30T18:30:00.000Z',
      closesAt: '2099-02-01T16:30:00.000Z',
    },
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
/** A 10-minute seat hold on `event` (by default its first ticket type). */
export function makeHold(event: EventItem, overrides: Partial<SeatHold> = {}): SeatHold {
  sequence += 1;
  const type = event.ticketTypes[0];
  const tickets = overrides.tickets ?? 1;
  const unitPrice = overrides.unitPrice ?? type.price;
  return {
    id: sequence,
    eventId: event.id,
    ticketType: { id: type.id, name: type.name },
    tickets,
    unitPrice,
    totalPrice: unitPrice * tickets,
    status: 'active',
    createdAt: '2030-01-01T10:00:00.000Z',
    expiresAt: '2030-01-01T10:10:00.000Z',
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

/** Platform revenue as the admin sees it: one payment and one refund by the same customer. */
export function makeRevenue(overrides: Partial<Revenue> = {}): Revenue {
  const customer = { id: 1, name: 'Asha Patel', email: 'asha@example.com' };
  return {
    collected: 4497,
    refunded: 1499,
    balance: 2998,
    transactions: [
      {
        id: 2,
        type: 'refund',
        amount: -1499,
        description: 'Refund for cancelled booking #3: Rock Night',
        bookingId: 3,
        createdAt: '2030-01-01T11:00:00.000Z',
        user: customer,
      },
      {
        id: 1,
        type: 'payment',
        amount: 2998,
        description: 'Payment for 2 x Rock Night (ROCK-1)',
        bookingId: 4,
        createdAt: '2030-01-01T10:00:00.000Z',
        user: customer,
      },
    ],
    ...overrides,
  };
}
