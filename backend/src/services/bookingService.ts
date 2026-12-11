import type { Clock } from '../clock';
import type { TransactionRunner } from '../db/transaction';
import { isCancellable, summariseEvent, type BookingDetails, type BookingWithEvent } from '../domain/booking';
import { hasStarted, type Event } from '../domain/event';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors';
import type { BookingRepository } from '../repositories/bookingRepository';
import type { EventRepository } from '../repositories/eventRepository';
import { eventNotFound, type EventDeletionHook } from './eventService';
import type { Payments } from './payments';

/**
 * Booking rules:
 * - tickets must not exceed the seats available, and failed requests change nothing;
 * - events that have started can't be booked;
 * - the price is copied at booking time: total = ticket price x tickets;
 * - the total is paid up front (wallet); cancelling refunds it.
 */
export class BookingService implements EventDeletionHook {
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly payments: Payments,
    private readonly transaction: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /**
   * Books `tickets` (a whole number >= 1, validated at the HTTP boundary) for a user and charges
   * the total. Seats, booking and payment are one transaction: if payment fails, nothing changes.
   */
  book(userId: number, eventId: number, tickets: number): BookingDetails {
    return this.transaction(() => {
      const now = this.clock.now();
      const event = this.events.findById(eventId);
      if (!event) throw eventNotFound();
      this.assertBookable(event, tickets, now);

      if (!this.events.reserveSeats(eventId, tickets)) {
        throw insufficientSeats(event.seatsAvailable);
      }

      const totalPriceCents = event.priceCents * tickets;
      const booking = this.bookings.create({
        userId,
        eventId,
        tickets,
        unitPriceCents: event.priceCents,
        totalPriceCents,
        status: 'confirmed',
        bookedAt: now.toISOString(),
        cancelledAt: null,
      });
      this.payments.chargeForBooking({
        userId,
        bookingId: booking.id,
        amountCents: totalPriceCents,
        description: `Payment for ${tickets} x ${event.name} (${event.code})`,
      });
      return this.withCancellability({ ...booking, event: summariseEvent(event) }, now);
    });
  }

  /** The user's bookings, newest first. */
  listForUser(userId: number): BookingDetails[] {
    const now = this.clock.now();
    return this.bookings.findByUser(userId).map((booking) => this.withCancellability(booking, now));
  }

  /**
   * Cancels a booking: only its owner may do so, only before the event starts, and only once.
   * The booking is kept (status "cancelled"), its tickets go back to the event's seats and
   * the amount paid goes back to the wallet (reported as `refundedCents`).
   */
  cancel(userId: number, bookingId: number): { booking: BookingDetails; refundedCents: number } {
    return this.transaction(() => {
      const now = this.clock.now();
      const booking = this.bookings.findById(bookingId);
      if (!booking) throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      if (booking.userId !== userId) {
        throw new ForbiddenError('You can only cancel your own bookings', 'NOT_BOOKING_OWNER');
      }
      if (booking.status === 'cancelled') throw alreadyCancelled();
      if (hasStarted(booking.event, now)) {
        throw new ConflictError(
          'This event has already started, so the booking can no longer be cancelled',
          'EVENT_ALREADY_STARTED',
        );
      }

      // Conditional update: a concurrent cancel of the same booking can only succeed once.
      if (!this.bookings.markCancelled(bookingId, now.toISOString())) throw alreadyCancelled();
      this.events.increaseSeats(booking.eventId, booking.tickets);
      const refundedCents = this.payments.refundBooking({
        userId: booking.userId,
        bookingId,
        description: `Refund for cancelled booking #${bookingId}: ${booking.event.name}`,
      });

      const cancelled: BookingWithEvent = { ...booking, status: 'cancelled', cancelledAt: now.toISOString() };
      return { booking: this.withCancellability(cancelled, now), refundedCents };
    });
  }

  /**
   * Runs inside the event-deletion transaction: customers with confirmed bookings for an
   * event that hasn't happened yet get their money back before the bookings are removed.
   */
  beforeEventDeleted(event: Event): void {
    if (hasStarted(event, this.clock.now())) return;
    for (const booking of this.bookings.findConfirmedByEvent(event.id)) {
      this.payments.refundBooking({
        userId: booking.userId,
        bookingId: booking.id,
        description: `Refund: ${event.name} was cancelled by the organiser`,
      });
    }
  }

  private assertBookable(event: Event, tickets: number, now: Date): void {
    if (hasStarted(event, now)) {
      throw new ConflictError(
        'This event has already started and can no longer be booked',
        'EVENT_ALREADY_STARTED',
      );
    }
    if (event.seatsAvailable === 0) {
      throw new ConflictError('This event is sold out', 'SOLD_OUT');
    }
    if (tickets > event.seatsAvailable) {
      throw insufficientSeats(event.seatsAvailable);
    }
  }

  private withCancellability(booking: BookingWithEvent, now: Date): BookingDetails {
    return { ...booking, canCancel: isCancellable(booking, now) };
  }
}

function alreadyCancelled(): ConflictError {
  return new ConflictError('This booking has already been cancelled', 'BOOKING_ALREADY_CANCELLED');
}

function insufficientSeats(available: number): ConflictError {
  const seats = available === 1 ? '1 seat is' : `${available} seats are`;
  return new ConflictError(
    `Not enough seats: only ${seats} available for this event`,
    'INSUFFICIENT_SEATS',
  );
}
