import { createHmac, timingSafeEqual } from 'node:crypto';

/** What a ticket code is made from. */
export interface TicketSubject {
  id: number;
  bookedAt: string;
}

/**
 * Turns bookings into ticket codes such as "42-7F3A91C04BD2E8A1F6C3": the booking id plus a signature, so
 * codes can't be guessed or forged, yet any code can be checked without storing anything. The signature
 * covers the booking time too, so if the database is reset (as on the free demo host) and ids are reused,
 * old tickets don't match the new bookings.
 */
export class TicketCodes {
  private readonly key: Buffer;

  constructor(secret: string) {
    // A key derived for this purpose only, so the JWT secret is never used directly for anything else.
    this.key = createHmac('sha256', secret).update('ticket-codes:v1').digest();
  }

  codeFor(booking: TicketSubject): string {
    return `${booking.id}-${this.signature(booking)}`;
  }

  /** The booking id a well-formed code names (not yet checked: see `isGenuine`), or null. */
  bookingIdIn(code: string): number | null {
    const match = /^([1-9]\d{0,11})-[0-9A-Fa-f]{20}$/.exec(code.trim());
    return match ? Number(match[1]) : null;
  }

  /** Whether `code` was really issued for `booking`. */
  isGenuine(code: string, booking: TicketSubject): boolean {
    if (this.bookingIdIn(code) !== booking.id) return false;
    const given = Buffer.from(code.trim().slice(-20).toUpperCase());
    return timingSafeEqual(given, Buffer.from(this.signature(booking)));
  }

  private signature(booking: TicketSubject): string {
    return createHmac('sha256', this.key)
      .update(`booking:${booking.id}:${booking.bookedAt}`)
      .digest('hex')
      .slice(0, 20)
      .toUpperCase();
  }
}
