/**
 * How bookings are paid for. BookingService depends on this interface rather than on the
 * wallet itself, so another payment method could be plugged in without changing booking rules.
 * Both operations must run inside the caller's transaction.
 */
export interface Payments {
  /** Takes `amountCents` from the user, or throws a 402 error if they can't afford it. */
  chargeForBooking(charge: {
    userId: number;
    bookingId: number;
    amountCents: number;
    description: string;
  }): void;

  /**
   * Returns `percent` (default 100) of what is still held for the booking to the user; the rest stays
   * with the platform. Returns the amount refunded.
   */
  refundBooking(refund: { userId: number; bookingId: number; description: string; percent?: number }): number;
}
