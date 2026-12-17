import type { Clock } from '../clock';
import type { TransactionRunner } from '../db/transaction';
import {
  CANCELLATION_CUTOFF_HOURS,
  cancellationTerms,
  isCancellable,
  MAX_TICKETS_PER_CUSTOMER,
  summariseEvent,
  type BookingDetails,
  type BookingWithEvent,
} from '../domain/booking';
import { hasStarted, type Event, type TicketType } from '../domain/event';
import { holdExpiry, type HoldDetails, type SeatHold } from '../domain/hold';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors';
import type { BookingRepository } from '../repositories/bookingRepository';
import type { EventRepository } from '../repositories/eventRepository';
import type { HoldRepository } from '../repositories/holdRepository';
import { eventNotFound, pickTicketType, type EventDeletionHook } from './eventService';
import type { Payments } from './payments';

/**
 * Booking rules:
 * - tickets are of one ticket type and must not exceed that type's seats; failed requests change nothing;
 * - at most 10 tickets per booking, and per customer per event across bookings and holds;
 * - events that have started can't be booked;
 * - the price is copied at booking time: total = ticket price x tickets;
 * - the total is paid up front (wallet); cancelling refunds all of it up to 48 hours before the event,
 *   half of it until 2 hours before, and is closed after that (see `cancellationTerms`);
 * - when the organiser deletes an upcoming event, every booking is refunded in full.
 *
 * Checkout can happen in two steps, as on real ticketing sites: `hold` keeps the chosen seats for
 * 10 minutes at today's price, and `confirmHold` pays and turns them into a booking. Holds that are not
 * paid in time expire and the seats go back on sale. `book` does both steps at once.
 */
export class BookingService implements EventDeletionHook {
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly holds: HoldRepository,
    private readonly payments: Payments,
    private readonly transaction: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /**
   * Keeps `tickets` seats of a ticket type for the user for 10 minutes while they pay, at the current
   * price. Same checks as booking. Starting a new checkout for an event replaces the user's earlier hold.
   */
  hold(userId: number, eventId: number, tickets: number, ticketTypeId?: number): HoldDetails {
    this.releaseExpiredHolds();
    return this.transaction(() => {
      const now = this.clock.now();
      for (const previous of this.holds.findActive(userId, eventId)) this.giveBack(previous, 'released');

      const event = this.events.findById(eventId);
      if (!event) throw eventNotFound();
      const type = pickTicketType(event, ticketTypeId, 'Choose a ticket type (ticketTypeId) for this event');
      this.assertBookable(event, type, tickets, now);
      this.assertWithinCustomerLimit(userId, eventId, tickets);
      if (!this.events.reserveSeats(type.id, tickets)) throw insufficientSeats(event, type);

      const hold = this.holds.create({
        userId,
        eventId,
        ticketTypeId: type.id,
        tickets,
        unitPriceCents: type.priceCents,
        createdAt: now.toISOString(),
        expiresAt: holdExpiry(now),
      });
      return { ...hold, ticketTypeName: type.name, event: summariseEvent(event) };
    });
  }

  /**
   * Pays for a hold and turns it into a confirmed booking at the held price. If payment fails
   * (e.g. not enough money) nothing changes and the hold stays, so the user can top up and retry.
   */
  confirmHold(userId: number, holdId: number): BookingDetails {
    this.releaseExpiredHolds();
    return this.transaction(() => {
      const now = this.clock.now();
      const hold = this.ownHold(userId, holdId);
      if (hold.status === 'expired' || (hold.status === 'active' && hold.expiresAt <= now.toISOString())) {
        throw new ConflictError(
          'Your seats were held for 10 minutes and have been released. Please choose your tickets again.',
          'HOLD_EXPIRED',
        );
      }
      if (hold.status === 'confirmed') {
        throw new ConflictError('These tickets have already been paid for', 'HOLD_ALREADY_CONFIRMED');
      }
      if (hold.status === 'released') {
        throw new ConflictError('These seats were released. Please choose your tickets again.', 'HOLD_RELEASED');
      }

      const event = this.events.findById(hold.eventId);
      const type = event?.ticketTypes.find((candidate) => candidate.id === hold.ticketTypeId);
      if (!event || !type) throw eventNotFound();
      if (hasStarted(event, now)) {
        throw new ConflictError('This event has already started and can no longer be booked', 'EVENT_ALREADY_STARTED');
      }

      const booking = this.recordPaidBooking(userId, event, type, hold.tickets, hold.unitPriceCents, now);
      // The seats were taken when held, so they only change hands here.
      if (!this.holds.close(hold.id, 'confirmed', booking.id)) {
        throw new ConflictError('These tickets have already been paid for', 'HOLD_ALREADY_CONFIRMED');
      }
      return booking;
    });
  }

  /** Gives up a hold, putting its seats back on sale. Releasing a hold that is already closed does nothing. */
  releaseHold(userId: number, holdId: number): void {
    this.transaction(() => {
      const hold = this.ownHold(userId, holdId);
      if (hold.status !== 'active') return;
      this.giveBack(hold, hold.expiresAt <= this.clock.now().toISOString() ? 'expired' : 'released');
    });
  }

  /** Puts the seats of holds that ran out of time back on sale. Returns how many holds expired. */
  releaseExpiredHolds(): number {
    return this.transaction(() => {
      const expired = this.holds.findExpired(this.clock.now().toISOString());
      return expired.filter((hold) => this.giveBack(hold, 'expired')).length;
    });
  }

  /**
   * Books `tickets` (1..10, validated at the HTTP boundary) of a ticket type for a user and charges the
   * total. The type can be left out when the event has only one. Seats, booking and payment are one
   * transaction: if payment fails, nothing changes.
   */
  book(userId: number, eventId: number, tickets: number, ticketTypeId?: number): BookingDetails {
    this.releaseExpiredHolds();
    return this.transaction(() => {
      const now = this.clock.now();
      const event = this.events.findById(eventId);
      if (!event) throw eventNotFound();
      const type = pickTicketType(event, ticketTypeId, 'Choose a ticket type (ticketTypeId) for this event');
      this.assertBookable(event, type, tickets, now);
      this.assertWithinCustomerLimit(userId, eventId, tickets);

      if (!this.events.reserveSeats(type.id, tickets)) {
        throw insufficientSeats(event, type);
      }
      return this.recordPaidBooking(userId, event, type, tickets, type.priceCents, now);
    });
  }

  /** Stores a confirmed booking for seats already taken, and charges the user's wallet for it. */
  private recordPaidBooking(
    userId: number,
    event: Event,
    type: TicketType,
    tickets: number,
    unitPriceCents: number,
    now: Date,
  ): BookingDetails {
    const totalPriceCents = unitPriceCents * tickets;
    const booking = this.bookings.create({
      userId,
      eventId: event.id,
      ticketTypeId: type.id,
      ticketTypeName: type.name,
      tickets,
      unitPriceCents,
      totalPriceCents,
      status: 'confirmed',
      bookedAt: now.toISOString(),
      cancelledAt: null,
    });
    this.payments.chargeForBooking({
      userId,
      bookingId: booking.id,
      amountCents: totalPriceCents,
      description: `Payment for ${tickets} x ${event.name}${typeLabel(event, type)} (${event.code})`,
    });
    return this.withCancellability({ ...booking, event: summariseEvent(event) }, now);
  }

  private ownHold(userId: number, holdId: number): SeatHold {
    const hold = this.holds.findById(holdId);
    // Someone else's hold is reported as missing, so hold ids reveal nothing.
    if (!hold || hold.userId !== userId) throw new NotFoundError('Seat hold not found', 'HOLD_NOT_FOUND');
    return hold;
  }

  /** Closes an active hold and puts its seats back. False if another request closed it first. */
  private giveBack(hold: SeatHold, outcome: 'released' | 'expired'): boolean {
    if (!this.holds.close(hold.id, outcome)) return false;
    this.events.increaseSeats(hold.ticketTypeId, hold.tickets);
    return true;
  }

  /** The user's bookings, newest first. */
  listForUser(userId: number): BookingDetails[] {
    const now = this.clock.now();
    return this.bookings.findByUser(userId).map((booking) => this.withCancellability(booking, now));
  }

  /**
   * Cancels a booking: only its owner may do so, only until 2 hours before the event starts, and only once.
   * The booking is kept (status "cancelled"), its tickets go back on sale and the refund the policy allows
   * (all of it up to 48 hours before, half after that) goes back to the wallet.
   */
  cancel(
    userId: number,
    bookingId: number,
  ): { booking: BookingDetails; refundedCents: number; refundPercent: number } {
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
      const { refundPercent } = cancellationTerms(booking.event.startsAt, now);
      if (refundPercent === 0) {
        throw new ConflictError(
          `Bookings can't be cancelled in the last ${CANCELLATION_CUTOFF_HOURS} hours before the event`,
          'CANCELLATION_CLOSED',
        );
      }

      // Conditional update: a concurrent cancel of the same booking can only succeed once.
      if (!this.bookings.markCancelled(bookingId, now.toISOString())) throw alreadyCancelled();
      const ticketTypeId = booking.ticketTypeId ?? this.events.findById(booking.eventId)?.ticketTypes[0]?.id;
      if (ticketTypeId !== undefined) this.events.increaseSeats(ticketTypeId, booking.tickets);
      const share = refundPercent === 100 ? '' : ` (${refundPercent}%)`;
      const refundedCents = this.payments.refundBooking({
        userId: booking.userId,
        bookingId,
        percent: refundPercent,
        description: `Refund${share} for cancelled booking #${bookingId}: ${booking.event.name}`,
      });

      const cancelled: BookingWithEvent = { ...booking, status: 'cancelled', cancelledAt: now.toISOString() };
      return { booking: this.withCancellability(cancelled, now), refundedCents, refundPercent };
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

  private assertBookable(event: Event, type: TicketType, tickets: number, now: Date): void {
    if (hasStarted(event, now)) {
      throw new ConflictError(
        'This event has already started and can no longer be booked',
        'EVENT_ALREADY_STARTED',
      );
    }
    if (event.seatsAvailable === 0) {
      throw new ConflictError('This event is sold out', 'SOLD_OUT');
    }
    if (type.seatsAvailable === 0) {
      throw new ConflictError(`${type.name} tickets are sold out`, 'SOLD_OUT');
    }
    if (tickets > type.seatsAvailable) {
      throw insufficientSeats(event, type);
    }
  }

  /** Stops one customer buying up an event: at most 10 tickets each, across their bookings and holds. */
  private assertWithinCustomerLimit(userId: number, eventId: number, tickets: number): void {
    const held = this.bookings.ticketsHeldBy(userId, eventId) + this.holds.ticketsHeldBy(userId, eventId);
    if (held + tickets <= MAX_TICKETS_PER_CUSTOMER) return;
    const left = MAX_TICKETS_PER_CUSTOMER - held;
    throw new ConflictError(
      left <= 0
        ? `You already have the maximum of ${MAX_TICKETS_PER_CUSTOMER} tickets for this event`
        : `You can have at most ${MAX_TICKETS_PER_CUSTOMER} tickets for this event. You already have ${held}, ` +
            `so you can book ${left} more.`,
      'TICKET_LIMIT_REACHED',
    );
  }

  private withCancellability(booking: BookingWithEvent, now: Date): BookingDetails {
    const canCancel = isCancellable(booking, now);
    const terms = cancellationTerms(booking.event.startsAt, now);
    return { ...booking, canCancel, cancellation: { ...terms, refundPercent: canCancel ? terms.refundPercent : 0 } };
  }
}

function alreadyCancelled(): ConflictError {
  return new ConflictError('This booking has already been cancelled', 'BOOKING_ALREADY_CANCELLED');
}

/** " - Gold" when the event has several ticket types, so ledger entries say which one was bought. */
function typeLabel(event: Event, type: TicketType): string {
  return event.ticketTypes.length > 1 ? ` - ${type.name}` : '';
}

function insufficientSeats(event: Event, type: TicketType): ConflictError {
  const available = type.seatsAvailable;
  const seats = available === 1 ? '1 seat is' : `${available} seats are`;
  const what = event.ticketTypes.length > 1 ? `${type.name} tickets` : 'this event';
  return new ConflictError(`Not enough seats: only ${seats} available for ${what}`, 'INSUFFICIENT_SEATS');
}
