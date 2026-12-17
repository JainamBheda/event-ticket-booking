/** Shapes returned by the backend API. */

export const EVENT_CATEGORIES = [
  'concert',
  'conference',
  'sports',
  'theatre',
  'comedy',
  'workshop',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export type Role = 'user' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

/** A kind of ticket for an event (e.g. "Gold"), with its own price and seats. */
export interface TicketType {
  id: number;
  name: string;
  price: number;
  seatsAvailable: number;
}

/** Most tickets in one booking, and per customer per event (the server enforces both). */
export const MAX_TICKETS_PER_BOOKING = 10;

export interface EventItem {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  /** ISO 8601 UTC timestamp. */
  startsAt: string;
  /** The cheapest ticket type's price. */
  price: number;
  /** Seats left across all ticket types. */
  seatsAvailable: number;
  /** Cheapest first; always at least one. */
  ticketTypes: TicketType[];
  description: string | null;
  /** Poster image URL. */
  imageUrl: string | null;
  city: string | null;
  /** ISO 8601 UTC timestamp, after startsAt. */
  endsAt: string | null;
  /** The public listing an imported event came from (null for events created here). */
  source: { name: string; url: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** The details of an event shared by create and update. */
export interface EventDetailsInput {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  description?: string | null;
  imageUrl?: string | null;
  city?: string | null;
  endsAt?: string | null;
}

/** A new event, with its ticket types. */
export interface EventInput extends EventDetailsInput {
  ticketTypes: { name: string; price: number; seatsAvailable: number }[];
}

/**
 * Changes to an event. A ticket type with `id` is renamed or re-priced (its seats change through
 * add-seats); one without `id` is added and needs its seats.
 */
export interface EventUpdate extends Partial<EventDetailsInput> {
  ticketTypes?: { id?: number; name: string; price: number; seatsAvailable?: number }[];
}

/** A city with upcoming events. */
export interface CityCount {
  city: string;
  events: number;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  id: number;
  userId: number;
  eventId: number;
  ticketType: { id: number; name: string } | null;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  canCancel: boolean;
  /**
   * The refund policy: everything back up to 48 hours before the event, half until 2 hours before,
   * then cancelling closes. `refundPercent`/`refundAmount` are what cancelling now gives back.
   */
  cancellation: {
    refundPercent: number;
    refundAmount: number;
    fullRefundUntil: string;
    closesAt: string;
  };
  event: Pick<EventItem, 'id' | 'code' | 'name' | 'venue' | 'category' | 'startsAt'>;
}

/**
 * Seats kept for the user for a few minutes while they pay (step 1 of checkout).
 * Confirming pays for them at `unitPrice`; after `expiresAt` they go back on sale.
 */
export interface SeatHold {
  id: number;
  eventId: number;
  ticketType: { id: number; name: string };
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: 'active' | 'confirmed' | 'released' | 'expired';
  createdAt: string;
  expiresAt: string;
  event: Booking['event'];
}

export interface EventFilters {
  name?: string;
  venue?: string;
  city?: string;
  category?: EventCategory | '';
  from?: string;
  to?: string;
  minPrice?: string;
  maxPrice?: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export type WalletTransactionType = 'top_up' | 'payment' | 'refund';

/** A wallet ledger entry. `amount` is signed from the user's side: + top-up/refund, - payment. */
export interface WalletTransaction {
  id: number;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  bookingId: number | null;
  createdAt: string;
}

export interface Wallet {
  balance: number;
  transactions: WalletTransaction[];
}

export interface TopUpResponse {
  balance: number;
  transaction: WalletTransaction;
}

/** A booking that was just paid for. Its e-ticket is emailed in the background. */
export interface ConfirmedBooking {
  booking: Booking;
  /** Where the e-ticket is being emailed; null when the server doesn't send real email. */
  ticketEmailedTo: string | null;
}

/** The public check a ticket's QR code opens (no login needed). */
export interface TicketCheck {
  code: string;
  bookingId: number;
  status: BookingStatus;
  /** First name and initial, e.g. "Asha P." */
  holder: string;
  tickets: number;
  ticketTypeName: string | null;
  event: { name: string; venue: string; city: string | null; startsAt: string; endsAt: string | null };
}

export interface CancelBookingResponse {
  booking: Booking;
  /** How much went back to the wallet (0 if the booking was never paid for). */
  refund: number;
  /** The share of the price refunded under the cancellation policy. */
  refundPercent: number;
}

/** A payment or refund as the platform sees it: + money in (payment), - money out (refund). */
export interface PlatformTransaction {
  id: number;
  type: Exclude<WalletTransactionType, 'top_up'>;
  amount: number;
  description: string;
  bookingId: number | null;
  createdAt: string;
  user: Pick<User, 'id' | 'name' | 'email'>;
}

export interface Revenue {
  collected: number;
  refunded: number;
  balance: number;
  transactions: PlatformTransaction[];
}
