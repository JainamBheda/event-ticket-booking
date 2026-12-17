import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bearer,
  bookingCount,
  bookTickets,
  createAdmin,
  createEvent,
  registerUser,
  seatsOf,
  type AuthenticatedUser,
} from './helpers/fixtures';
import { createTestContext, TEST_NOW, type TestContext } from './helpers/testApp';

describe('POST /api/events/:id/book', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let user: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    user = await registerUser(ctx);
  });

  it('requires authentication', async () => {
    const event = await createEvent(ctx, admin.token);

    const response = await request(ctx.app).post(`/api/events/${event.id}/book`).send({ tickets: 1 });

    expect(response.status).toBe(401);
  });

  it('books tickets, stores the booking and reduces the seats available', async () => {
    const event = await createEvent(ctx, admin.token, { price: 49.99, seatsAvailable: 10 });

    const response = await bookTickets(ctx, user.token, event.id, 2);

    expect(response.status).toBe(201);
    expect(response.body.booking).toEqual({
      id: expect.any(Number),
      userId: user.user.id,
      eventId: event.id,
      ticketType: { id: event.ticketTypes[0].id, name: 'General' },
      tickets: 2,
      unitPrice: 49.99,
      totalPrice: 99.98,
      status: 'confirmed',
      bookedAt: TEST_NOW.toISOString(),
      cancelledAt: null,
      canCancel: true,
      cancellation: {
        refundPercent: 100,
        refundAmount: 99.98,
        fullRefundUntil: new Date(new Date(event.startsAt).getTime() - 48 * 3600_000).toISOString(),
        closesAt: new Date(new Date(event.startsAt).getTime() - 2 * 3600_000).toISOString(),
      },
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt,
      },
    });
    expect(seatsOf(ctx, event.id)).toBe(8);
    expect(bookingCount(ctx, event.id)).toBe(1);
  });

  it('calculates the total price exactly, without floating-point drift', async () => {
    const event = await createEvent(ctx, admin.token, { price: 19.99 });

    const response = await bookTickets(ctx, user.token, event.id, 3);

    expect(response.body.booking.totalPrice).toBe(59.97);
  });

  it.each([
    ['zero tickets', 0],
    ['a negative number', -1],
    ['a fraction', 2.5],
    ['a numeric string', '2'],
    ['null', null],
    ['nothing', undefined],
  ])('rejects %s with 400 and leaves the seats unchanged', async (_case, tickets) => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 10 });

    const response = await bookTickets(ctx, user.token, event.id, tickets);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toMatch(/ticket/i);
    expect(seatsOf(ctx, event.id)).toBe(10);
    expect(bookingCount(ctx, event.id)).toBe(0);
  });

  it('rejects more tickets than the seats available with 409 and changes nothing', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 3 });

    const response = await bookTickets(ctx, user.token, event.id, 4);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('INSUFFICIENT_SEATS');
    expect(response.body.error.message).toContain('3');
    expect(seatsOf(ctx, event.id)).toBe(3);
    expect(bookingCount(ctx, event.id)).toBe(0);
  });

  it('allows booking every remaining seat, after which the event is sold out', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 3 });

    const lastSeats = await bookTickets(ctx, user.token, event.id, 3);
    const soldOut = await bookTickets(ctx, user.token, event.id, 1);

    expect(lastSeats.status).toBe(201);
    expect(seatsOf(ctx, event.id)).toBe(0);
    expect(soldOut.status).toBe(409);
    expect(soldOut.body.error.code).toBe('SOLD_OUT');
  });

  it('rejects booking an event that has already started with 409', async () => {
    const event = await createEvent(ctx, admin.token, {
      startsAt: '2030-01-05T18:00:00.000Z',
      seatsAvailable: 10,
    });
    ctx.clock.set('2030-01-05T18:00:00.000Z');

    const response = await bookTickets(ctx, user.token, event.id, 1);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(seatsOf(ctx, event.id)).toBe(10);
  });

  it('returns 404 for an event that does not exist', async () => {
    const response = await bookTickets(ctx, user.token, 9999, 1);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });
});

describe('POST /api/events/:id/add-seats', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  function addSeats(token: string, eventId: number, seats: unknown) {
    return request(ctx.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set(...bearer(token))
      .send({ seats });
  }

  it('lets an admin add seats to an event', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 10 });

    const response = await addSeats(admin.token, event.id, 50);

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ id: event.id, seatsAvailable: 60 });
    expect(seatsOf(ctx, event.id)).toBe(60);
  });

  it('can re-open a sold-out event', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 0 });

    await addSeats(admin.token, event.id, 5);

    expect(seatsOf(ctx, event.id)).toBe(5);
  });

  it('rejects regular users with 403', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 10 });
    const user = await registerUser(ctx);

    const response = await addSeats(user.token, event.id, 50);

    expect(response.status).toBe(403);
    expect(seatsOf(ctx, event.id)).toBe(10);
  });

  it.each([
    ['zero', 0],
    ['a negative number', -5],
    ['a fraction', 1.5],
    ['text', 'ten'],
    ['nothing', undefined],
  ])('rejects %s with 400 and leaves the seats unchanged', async (_case, seats) => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 10 });

    const response = await addSeats(admin.token, event.id, seats);

    expect(response.status).toBe(400);
    expect(seatsOf(ctx, event.id)).toBe(10);
  });

  it('returns 404 for an event that does not exist', async () => {
    const response = await addSeats(admin.token, 9999, 5);

    expect(response.status).toBe(404);
  });
});

describe('GET /api/bookings/me', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  it('requires authentication', async () => {
    const response = await request(ctx.app).get('/api/bookings/me');

    expect(response.status).toBe(401);
  });

  it('returns an empty list for a user without bookings', async () => {
    const user = await registerUser(ctx);

    const response = await request(ctx.app).get('/api/bookings/me').set(...bearer(user.token));

    expect(response.status).toBe(200);
    expect(response.body.bookings).toEqual([]);
  });

  it("returns only the caller's bookings, newest first, with their events", async () => {
    const alice = await registerUser(ctx);
    const bob = await registerUser(ctx);
    const concert = await createEvent(ctx, admin.token, { name: 'Concert' });
    const play = await createEvent(ctx, admin.token, { name: 'Play' });
    await bookTickets(ctx, alice.token, concert.id, 1);
    ctx.clock.set('2030-01-01T13:00:00.000Z');
    await bookTickets(ctx, alice.token, play.id, 2);
    await bookTickets(ctx, bob.token, concert.id, 4);

    const response = await request(ctx.app).get('/api/bookings/me').set(...bearer(alice.token));

    expect(response.body.bookings).toHaveLength(2);
    expect(response.body.bookings.map((b: { event: { name: string } }) => b.event.name)).toEqual([
      'Play',
      'Concert',
    ]);
    expect(response.body.bookings[0]).toMatchObject({ userId: alice.user.id, tickets: 2, status: 'confirmed' });
  });

  it('keeps the price paid even if the event price changes later', async () => {
    const user = await registerUser(ctx);
    const event = await createEvent(ctx, admin.token, { price: 30 });
    await bookTickets(ctx, user.token, event.id, 2);
    await request(ctx.app).put(`/api/events/${event.id}`).set(...bearer(admin.token)).send({ price: 99 });

    const response = await request(ctx.app).get('/api/bookings/me').set(...bearer(user.token));

    expect(response.body.bookings[0]).toMatchObject({ unitPrice: 30, totalPrice: 60 });
  });

  it('marks bookings for events that have started as no longer cancellable', async () => {
    const user = await registerUser(ctx);
    const event = await createEvent(ctx, admin.token, { startsAt: '2030-01-10T10:00:00.000Z' });
    await bookTickets(ctx, user.token, event.id, 1);

    const before = await request(ctx.app).get('/api/bookings/me').set(...bearer(user.token));
    ctx.clock.set('2030-01-10T10:00:00.000Z');
    const after = await request(ctx.app).get('/api/bookings/me').set(...bearer(user.token));

    expect(before.body.bookings[0].canCancel).toBe(true);
    expect(after.body.bookings[0].canCancel).toBe(false);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let owner: AuthenticatedUser;
  let event: { id: number };
  let bookingId: number;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    owner = await registerUser(ctx);
    event = await createEvent(ctx, admin.token, {
      startsAt: '2030-01-10T10:00:00.000Z',
      seatsAvailable: 10,
    });
    const booked = await bookTickets(ctx, owner.token, event.id, 3);
    bookingId = booked.body.booking.id;
  });

  function cancel(token: string, id: number | string = bookingId) {
    return request(ctx.app).post(`/api/bookings/${id}/cancel`).set(...bearer(token));
  }

  it('lets the owner cancel, marking the booking cancelled and returning the seats', async () => {
    ctx.clock.set('2030-01-02T08:00:00.000Z');

    const response = await cancel(owner.token);

    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      id: bookingId,
      status: 'cancelled',
      cancelledAt: '2030-01-02T08:00:00.000Z',
      canCancel: false,
    });
    expect(seatsOf(ctx, event.id)).toBe(10);
  });

  it('keeps the cancelled booking in the history', async () => {
    await cancel(owner.token);

    const response = await request(ctx.app).get('/api/bookings/me').set(...bearer(owner.token));

    expect(response.body.bookings).toEqual([expect.objectContaining({ id: bookingId, status: 'cancelled' })]);
  });

  it('rejects another user with 403 and changes nothing', async () => {
    const stranger = await registerUser(ctx);

    const response = await cancel(stranger.token);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_BOOKING_OWNER');
    expect(seatsOf(ctx, event.id)).toBe(7);
  });

  it('does not let even an admin cancel someone else\'s booking', async () => {
    const response = await cancel(admin.token);

    expect(response.status).toBe(403);
  });

  it('rejects cancelling the same booking twice with 409 and returns the seats only once', async () => {
    await cancel(owner.token);

    const second = await cancel(owner.token);

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    expect(seatsOf(ctx, event.id)).toBe(10);
  });

  it('rejects cancelling once the event has started with 409 and keeps the seats taken', async () => {
    ctx.clock.set('2030-01-10T10:00:00.000Z');

    const response = await cancel(owner.token);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(seatsOf(ctx, event.id)).toBe(7);
  });

  describe('refund policy', () => {
    async function balance(): Promise<number> {
      return (await request(ctx.app).get('/api/wallet').set(...bearer(owner.token))).body.balance;
    }

    it('tells the customer what cancelling gives back, and until when', async () => {
      const mine = await request(ctx.app).get('/api/bookings/me').set(...bearer(owner.token));

      expect(mine.body.bookings[0].cancellation).toEqual({
        refundPercent: 100,
        refundAmount: 149.97,
        fullRefundUntil: '2030-01-08T10:00:00.000Z',
        closesAt: '2030-01-10T08:00:00.000Z',
      });
    });

    it('refunds everything up to 48 hours before the event', async () => {
      ctx.clock.set('2030-01-08T09:59:59.999Z');

      const response = await cancel(owner.token);

      expect(response.body).toMatchObject({ refund: 149.97, refundPercent: 100 });
      expect(await balance()).toBe(100_000);
    });

    it('refunds half from 48 hours before, and the platform keeps the rest', async () => {
      ctx.clock.set('2030-01-08T10:00:00.000Z');
      const before = await request(ctx.app).get('/api/bookings/me').set(...bearer(owner.token));
      expect(before.body.bookings[0].cancellation).toMatchObject({ refundPercent: 50, refundAmount: 74.99 });

      const response = await cancel(owner.token);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ refund: 74.99, refundPercent: 50 });
      expect(await balance()).toBe(99_925.02);
      expect(seatsOf(ctx, event.id)).toBe(10);
      const wallet = await request(ctx.app).get('/api/wallet').set(...bearer(owner.token));
      expect(wallet.body.transactions[0].description).toContain('Refund (50%)');
      const revenue = await request(ctx.app).get('/api/admin/revenue').set(...bearer(admin.token));
      expect(revenue.body).toMatchObject({ collected: 149.97, refunded: 74.99, balance: 74.98 });
    });

    it('closes cancellation 2 hours before the event', async () => {
      ctx.clock.set('2030-01-10T08:00:00.000Z');

      const response = await cancel(owner.token);
      const mine = await request(ctx.app).get('/api/bookings/me').set(...bearer(owner.token));

      expect(response.status).toBe(409);
      expect(response.body.error).toMatchObject({
        code: 'CANCELLATION_CLOSED',
        message: "Bookings can't be cancelled in the last 2 hours before the event",
      });
      expect(seatsOf(ctx, event.id)).toBe(7);
      expect(mine.body.bookings[0]).toMatchObject({
        canCancel: false,
        cancellation: { refundPercent: 0, refundAmount: 0 },
      });
    });

    it('refunds everything when the organiser cancels the event, however late', async () => {
      ctx.clock.set('2030-01-10T09:00:00.000Z');

      await request(ctx.app).delete(`/api/events/${event.id}`).set(...bearer(admin.token));

      expect(await balance()).toBe(100_000);
    });
  });

  it('returns 404 for a booking that does not exist', async () => {
    const response = await cancel(owner.token, 9999);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('returns 400 for an id that is not a positive whole number', async () => {
    const response = await cancel(owner.token, 'abc');

    expect(response.status).toBe(400);
  });

  it('requires authentication', async () => {
    const response = await request(ctx.app).post(`/api/bookings/${bookingId}/cancel`);

    expect(response.status).toBe(401);
  });
});
