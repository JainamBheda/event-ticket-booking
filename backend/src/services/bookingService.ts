import type { Clock } from '../clock';
import type { TransactionRunner } from '../db/transaction';
import { isCancellable, summariseEvent, type BookingDetails, type BookingWithEvent } from '../domain/booking';
import { hasStarted, type Event } from '../domain/event';
import { ConflictError } from '../errors';
import type { BookingRepository } from '../repositories/bookingRepository';
import type { EventRepository } from '../repositories/eventRepository';
import { eventNotFound } from './eventService';

/**
 * Booking rules:
 * - tickets must not exceed the seats available, and failed requests change nothing;
 * - events that have started can't be booked;
 * - the price is copied at booking time: total = ticket price x tickets.
 */
export class BookingService {
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly transaction: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Books `tickets` (a whole number >= 1, validated at the HTTP boundary) for a user. */
  book(userId: number, eventId: number, tickets: number): BookingDetails {
    return this.transaction(() => {
      const now = this.clock.now();
      const event = this.events.findById(eventId);
      if (!event) throw eventNotFound();
      this.assertBookable(event, tickets, now);

      if (!this.events.reserveSeats(eventId, tickets)) {
        throw insufficientSeats(event.seatsAvailable);
      }

      const booking = this.bookings.create({
        userId,
        eventId,
        tickets,
        unitPriceCents: event.priceCents,
        totalPriceCents: event.priceCents * tickets,
        status: 'confirmed',
        bookedAt: now.toISOString(),
        cancelledAt: null,
      });
      return this.withCancellability({ ...booking, event: summariseEvent(event) }, now);
    });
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

function insufficientSeats(available: number): ConflictError {
  const seats = available === 1 ? '1 seat is' : `${available} seats are`;
  return new ConflictError(
    `Not enough seats: only ${seats} available for this event`,
    'INSUFFICIENT_SEATS',
  );
}
