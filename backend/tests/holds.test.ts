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

const minutesLater = (minutes: number) => new Date(TEST_NOW.getTime() + minutes * 60_000);

describe('seat holds (two-step checkout)', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let user: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    user = await registerUser(ctx, { fundWallet: 10_000 });
  });

  function hold(eventId: number, tickets: number, token = user.token, ticketTypeId?: number) {
    return request(ctx.app)
      .post(`/api/events/${eventId}/hold`)
      .set(...bearer(token))
      .send({ tickets, ticketTypeId });
  }

  function confirm(holdId: number, token = user.token) {
    return request(ctx.app).post(`/api/holds/${holdId}/confirm`).set(...bearer(token));
  }

  function release(holdId: number, token = user.token) {
    return request(ctx.app).delete(`/api/holds/${holdId}`).set(...bearer(token));
  }

  async function balance(token = user.token): Promise<number> {
    return (await request(ctx.app).get('/api/wallet').set(...bearer(token))).body.balance;
  }

  it('keeps the seats for 10 minutes without charging, then books them when paid', async () => {
    const event = await createEvent(ctx, admin.token, { price: 500, seatsAvailable: 10 });

    const held = await hold(event.id, 3);

    expect(held.status).toBe(201);
    expect(held.body.hold).toMatchObject({
      eventId: event.id,
      ticketType: { id: event.ticketTypes[0].id, name: 'General' },
      tickets: 3,
      unitPrice: 500,
      totalPrice: 1500,
      status: 'active',
      createdAt: TEST_NOW.toISOString(),
      expiresAt: minutesLater(10).toISOString(),
      event: { id: event.id, name: event.name },
    });
    expect(seatsOf(ctx, event.id)).toBe(7);
    expect(await balance()).toBe(10_000);
    expect(bookingCount(ctx, event.id)).toBe(0);

    const paid = await confirm(held.body.hold.id);

    expect(paid.status).toBe(201);
    expect(paid.body.booking).toMatchObject({ tickets: 3, totalPrice: 1500, status: 'confirmed' });
    expect(seatsOf(ctx, event.id)).toBe(7);
    expect(await balance()).toBe(8500);
    expect((await confirm(held.body.hold.id)).body.error.code).toBe('HOLD_ALREADY_CONFIRMED');
  });

  it('charges the price at the time of the hold', async () => {
    const event = await createEvent(ctx, admin.token, { price: 500 });
    const held = await hold(event.id, 1);
    await request(ctx.app).put(`/api/events/${event.id}`).set(...bearer(admin.token)).send({ price: 900 });

    const paid = await confirm(held.body.hold.id);

    expect(paid.body.booking.unitPrice).toBe(500);
  });

  it('runs the same checks as booking', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 2 });

    expect((await hold(event.id, 3)).body.error.code).toBe('INSUFFICIENT_SEATS');
    expect((await hold(event.id, 11)).status).toBe(400);
    expect((await hold(9999, 1)).status).toBe(404);
    expect(seatsOf(ctx, event.id)).toBe(2);
  });

  it('stops others taking held seats', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 2 });
    await hold(event.id, 2);
    const other = await registerUser(ctx, { fundWallet: 10_000 });

    expect((await bookTickets(ctx, other.token, event.id, 1)).body.error.code).toBe('SOLD_OUT');
    expect((await hold(event.id, 1, other.token)).body.error.code).toBe('SOLD_OUT');
  });

  it('puts the seats back on sale once the hold expires, and refuses a late payment', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 2 });
    const held = await hold(event.id, 2);
    const other = await registerUser(ctx, { fundWallet: 10_000 });

    ctx.clock.set(minutesLater(10));
    const late = await confirm(held.body.hold.id);
    const someoneElse = await bookTickets(ctx, other.token, event.id, 2);

    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('HOLD_EXPIRED');
    expect(someoneElse.status).toBe(201);
    expect(await balance()).toBe(10_000);
  });

  it('gives the seats back when the customer releases the hold', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 5 });
    const held = await hold(event.id, 4);

    expect((await release(held.body.hold.id)).status).toBe(204);
    expect(seatsOf(ctx, event.id)).toBe(5);
    expect((await release(held.body.hold.id)).status).toBe(204);
    expect(seatsOf(ctx, event.id)).toBe(5);
    expect((await confirm(held.body.hold.id)).body.error.code).toBe('HOLD_RELEASED');
  });

  it('replaces an earlier hold when the customer starts checkout again', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 5 });
    const first = await hold(event.id, 4);

    const second = await hold(event.id, 2);

    expect(second.status).toBe(201);
    expect(seatsOf(ctx, event.id)).toBe(3);
    expect((await confirm(first.body.hold.id)).body.error.code).toBe('HOLD_RELEASED');
  });

  it("keeps the hold when payment fails, so the customer can top up and retry", async () => {
    const poor = await registerUser(ctx, { fundWallet: false });
    const event = await createEvent(ctx, admin.token, { price: 100, seatsAvailable: 5 });
    const held = await hold(event.id, 2, poor.token);

    const failed = await confirm(held.body.hold.id, poor.token);
    await request(ctx.app).post('/api/wallet/top-up').set(...bearer(poor.token)).send({ amount: 200 });
    const retried = await confirm(held.body.hold.id, poor.token);

    expect(failed.status).toBe(402);
    expect(seatsOf(ctx, event.id)).toBe(3);
    expect(retried.status).toBe(201);
  });

  it("counts held tickets towards the customer's limit", async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 50 });
    await bookTickets(ctx, user.token, event.id, 4);
    await hold(event.id, 6);

    const more = await bookTickets(ctx, user.token, event.id, 1);

    expect(more.body.error.code).toBe('TICKET_LIMIT_REACHED');
  });

  it("hides other customers' holds", async () => {
    const event = await createEvent(ctx, admin.token);
    const held = await hold(event.id, 1);
    const other = await registerUser(ctx, { fundWallet: 10_000 });

    expect((await confirm(held.body.hold.id, other.token)).status).toBe(404);
    expect((await release(held.body.hold.id, other.token)).status).toBe(404);
    expect((await confirm(9999)).body.error.code).toBe('HOLD_NOT_FOUND');
  });

  it('releases expired holds in the background sweep, without waiting for a request', async () => {
    const event = await createEvent(ctx, admin.token, { seatsAvailable: 5 });
    await hold(event.id, 2);
    const other = await registerUser(ctx);
    await hold(event.id, 1, other.token);

    expect(ctx.bookingService.releaseExpiredHolds()).toBe(0);
    ctx.clock.set(minutesLater(11));
    expect(ctx.bookingService.releaseExpiredHolds()).toBe(2);
    expect(seatsOf(ctx, event.id)).toBe(5);
    expect(ctx.bookingService.releaseExpiredHolds()).toBe(0);
  });

  it('drops holds with their event', async () => {
    const event = await createEvent(ctx, admin.token);
    const held = await hold(event.id, 1);

    await request(ctx.app).delete(`/api/events/${event.id}`).set(...bearer(admin.token));

    expect((await confirm(held.body.hold.id)).status).toBe(404);
  });
});
