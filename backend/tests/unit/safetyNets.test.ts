import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../../src/db/database';
import { isUniqueConstraintError } from '../../src/db/sqliteErrors';
import type { Event } from '../../src/domain/event';
import { errorHandler } from '../../src/http/middleware/errorHandler';
import type { BookingRepository } from '../../src/repositories/bookingRepository';
import type { EventRepository } from '../../src/repositories/eventRepository';
import type { HoldRepository } from '../../src/repositories/holdRepository';
import { BookingService } from '../../src/services/bookingService';
import type { Payments } from '../../src/services/payments';
import { TestClock } from '../helpers/testApp';

describe('isUniqueConstraintError', () => {
  it('recognises a real SQLite UNIQUE violation', () => {
    const db = openDatabase(':memory:');
    const insert = db.prepare(
      "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('A', 'a@example.com', 'x', 'user', 'now')",
    );
    insert.run();

    let caught: unknown;
    try {
      insert.run();
    } catch (error) {
      caught = error;
    }

    expect(isUniqueConstraintError(caught)).toBe(true);
    db.close();
  });

  it('ignores other errors and non-errors', () => {
    expect(isUniqueConstraintError(new Error('disk I/O error'))).toBe(false);
    expect(isUniqueConstraintError('UNIQUE constraint failed')).toBe(false);
  });
});

describe('errorHandler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hides unexpected errors behind a generic 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = express();
    app.get('/boom', () => {
      throw new Error('database password is hunter2');
    });
    app.use(errorHandler);

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
  });
});

describe('BookingService with test doubles', () => {
  const noHolds = { findExpired: () => [], ticketsHeldBy: () => 0 } as unknown as HoldRepository;
  const event: Event = {
    id: 1,
    code: 'EVT-1',
    name: 'Race condition',
    venue: 'Somewhere',
    category: 'concert',
    startsAt: '2030-06-01T10:00:00.000Z',
    priceCents: 1000,
    seatsAvailable: 5,
    ticketTypes: [{ id: 11, eventId: 1, name: 'General', priceCents: 1000, seatsAvailable: 5 }],
    description: null,
    imageUrl: null,
    city: null,
    endsAt: null,
    source: null,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
  };

  it('reports insufficient seats if another booking took them between the check and the update', () => {
    const events = {
      findById: () => event,
      // Simulates a concurrent booking winning the atomic UPDATE.
      reserveSeats: () => false,
    } as unknown as EventRepository;
    const bookings = { create: vi.fn(), ticketsHeldBy: () => 0 } as unknown as BookingRepository;
    const payments = fakePayments();
    const service = new BookingService(events, bookings, noHolds, payments, (work) => work(), new TestClock());

    expect(() => service.book(7, event.id, 2)).toThrow(expect.objectContaining({ code: 'INSUFFICIENT_SEATS' }));
    expect(bookings.create).not.toHaveBeenCalled();
    expect(payments.chargeForBooking).not.toHaveBeenCalled();
  });

  it('refuses a second cancellation that lost a race to the first', () => {
    const booking = {
      id: 3,
      userId: 7,
      eventId: event.id,
      ticketTypeId: 11,
      ticketTypeName: 'General',
      tickets: 2,
      unitPriceCents: 1000,
      totalPriceCents: 2000,
      status: 'confirmed' as const,
      bookedAt: '2030-01-01T00:00:00.000Z',
      cancelledAt: null,
      event,
    };
    const increaseSeats = vi.fn();
    const events = { increaseSeats } as unknown as EventRepository;
    const bookings = {
      findById: () => booking,
      // Simulates a concurrent cancel already flipping the status.
      markCancelled: () => false,
    } as unknown as BookingRepository;
    const payments = fakePayments();
    const service = new BookingService(events, bookings, noHolds, payments, (work) => work(), new TestClock());

    expect(() => service.cancel(7, booking.id)).toThrow(
      expect.objectContaining({ code: 'BOOKING_ALREADY_CANCELLED' }),
    );
    expect(increaseSeats).not.toHaveBeenCalled();
    expect(payments.refundBooking).not.toHaveBeenCalled();
  });
});

function fakePayments() {
  return { chargeForBooking: vi.fn(), refundBooking: vi.fn().mockReturnValue(0) } satisfies Payments;
}
