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
      tickets: 2,
      unitPrice: 49.99,
      totalPrice: 99.98,
      status: 'confirmed',
      bookedAt: TEST_NOW.toISOString(),
      cancelledAt: null,
      canCancel: true,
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
