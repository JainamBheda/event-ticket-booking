import type { EventSummary } from './booking';

/** How long chosen seats are kept for a customer while they pay. */
export const HOLD_MINUTES = 10;

export const HOLD_STATUSES = ['active', 'confirmed', 'released', 'expired'] as const;

/**
 * active: the seats are taken for the customer until `expiresAt`;
 * confirmed: paid for, now booking `bookingId`; released: given up by the customer;
 * expired: not paid in time, so the seats went back on sale.
 */
export type HoldStatus = (typeof HOLD_STATUSES)[number];

/** Seats of one ticket type kept aside for a customer during checkout. The price is fixed when held. */
export interface SeatHold {
  id: number;
  userId: number;
  eventId: number;
  ticketTypeId: number;
  tickets: number;
  unitPriceCents: number;
  status: HoldStatus;
  bookingId: number | null;
  createdAt: string;
  expiresAt: string;
}

/** A hold as returned to its customer. */
export interface HoldDetails extends SeatHold {
  ticketTypeName: string;
  event: EventSummary;
}

export function holdExpiry(now: Date): string {
  return new Date(now.getTime() + HOLD_MINUTES * 60_000).toISOString();
}
