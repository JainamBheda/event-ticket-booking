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
import { createTestContext, type TestContext } from './helpers/testApp';

describe('paying for bookings with the wallet', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let event: { id: number; name: string };

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    event = await createEvent(ctx, admin.token, { name: 'Rock Night', price: 500, seatsAvailable: 10 });
  });

  async function wallet(token: string) {
    return (await request(ctx.app).get('/api/wallet').set(...bearer(token))).body;
  }

  function cancel(token: string, bookingId: number) {
    return request(ctx.app).post(`/api/bookings/${bookingId}/cancel`).set(...bearer(token));
  }

  it('charges the total to the wallet and records the payment', async () => {
    const user = await registerUser(ctx, { fundWallet: 2000 });

    const booked = await bookTickets(ctx, user.token, event.id, 3);
    const after = await wallet(user.token);

    expect(booked.status).toBe(201);
    expect(after.balance).toBe(500);
    expect(after.transactions[0]).toMatchObject({
      type: 'payment',
      amount: -1500,
      balanceAfter: 500,
      bookingId: booked.body.booking.id,
      description: expect.stringContaining('Rock Night'),
    });
  });

  it('rejects a booking the wallet cannot cover with 402 and changes nothing', async () => {
    const user = await registerUser(ctx, { fundWallet: 1000 });

    const response = await bookTickets(ctx, user.token, event.id, 3);
    const after = await wallet(user.token);

    expect(response.status).toBe(402);
    expect(response.body.error.code).toBe('INSUFFICIENT_FUNDS');
    expect(response.body.error.message).toMatch(/wallet/i);
    expect(seatsOf(ctx, event.id)).toBe(10);
    expect(bookingCount(ctx, event.id)).toBe(0);
    expect(after.balance).toBe(1000);
    expect(after.transactions).toHaveLength(1);
  });

  it('tells the user what the booking costs and what their wallet holds', async () => {
    const cheap = await createEvent(ctx, admin.token, { code: 'CHEAP-1', price: 49.99 });
    const user = await registerUser(ctx, { fundWallet: 10 });

    const response = await bookTickets(ctx, user.token, cheap.id, 1);

    expect(response.status).toBe(402);
    expect(response.body.error.message).toContain('costs ₹49.99');
    expect(response.body.error.message).toContain('your wallet has ₹10');
  });

  it('rejects a booking with an empty wallet', async () => {
    const user = await registerUser(ctx, { fundWallet: false });

    const response = await bookTickets(ctx, user.token, event.id, 1);

    expect(response.status).toBe(402);
  });

  it('lets the user spend their exact balance', async () => {
    const user = await registerUser(ctx, { fundWallet: 1500 });

    const response = await bookTickets(ctx, user.token, event.id, 3);

    expect(response.status).toBe(201);
    expect((await wallet(user.token)).balance).toBe(0);
  });

  it('refunds what was paid when a booking is cancelled, even if the price changed', async () => {
    const user = await registerUser(ctx, { fundWallet: 2000 });
    const booked = await bookTickets(ctx, user.token, event.id, 2);
    await request(ctx.app).put(`/api/events/${event.id}`).set(...bearer(admin.token)).send({ price: 900 });

    const response = await cancel(user.token, booked.body.booking.id);
    const after = await wallet(user.token);

    expect(response.status).toBe(200);
    expect(response.body.refund).toBe(1000);
    expect(after.balance).toBe(2000);
    expect(after.transactions[0]).toMatchObject({
      type: 'refund',
      amount: 1000,
      balanceAfter: 2000,
      bookingId: booked.body.booking.id,
    });
  });

  it('refunds confirmed bookings when an admin deletes the event, but never twice', async () => {
    const alice = await registerUser(ctx, { fundWallet: 2000 });
    const bob = await registerUser(ctx, { fundWallet: 2000 });
    await bookTickets(ctx, alice.token, event.id, 2);
    const bobBooking = await bookTickets(ctx, bob.token, event.id, 1);
    await cancel(bob.token, bobBooking.body.booking.id);

    const response = await request(ctx.app).delete(`/api/events/${event.id}`).set(...bearer(admin.token));
    const aliceWallet = await wallet(alice.token);

    expect(response.status).toBe(204);
    expect(aliceWallet.balance).toBe(2000);
    expect(aliceWallet.transactions[0]).toMatchObject({
      type: 'refund',
      amount: 1000,
      description: expect.stringContaining('Rock Night'),
    });
    expect((await wallet(bob.token)).balance).toBe(2000);
  });

  it('does not refund a booking that was never paid for (made before wallets existed)', async () => {
    const user = await registerUser(ctx, { fundWallet: false });
    const legacy = ctx.db
      .prepare(
        "INSERT INTO bookings (user_id, event_id, tickets, unit_price_cents, total_price_cents, status, booked_at) VALUES (?, ?, 1, 50000, 50000, 'confirmed', '2030-01-01T00:00:00.000Z')",
      )
      .run(user.user.id, event.id);

    const response = await cancel(user.token, Number(legacy.lastInsertRowid));

    expect(response.status).toBe(200);
    expect(response.body.refund).toBe(0);
    expect((await wallet(user.token)).balance).toBe(0);
  });
});

describe('GET /api/admin/revenue', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  it('is only available to admins', async () => {
    const user = await registerUser(ctx);

    expect((await request(ctx.app).get('/api/admin/revenue')).status).toBe(401);
    expect((await request(ctx.app).get('/api/admin/revenue').set(...bearer(user.token))).status).toBe(403);
  });

  it('starts at zero', async () => {
    const response = await request(ctx.app).get('/api/admin/revenue').set(...bearer(admin.token));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ collected: 0, refunded: 0, balance: 0, transactions: [] });
  });

  it('shows money collected from bookings, refunds paid out and the platform balance', async () => {
    const event = await createEvent(ctx, admin.token, { name: 'Rock Night', price: 500 });
    const alice = await registerUser(ctx, { fundWallet: 5000 });
    const bob = await registerUser(ctx, { fundWallet: 5000 });
    await bookTickets(ctx, alice.token, event.id, 2);
    const bobBooking = await bookTickets(ctx, bob.token, event.id, 1);
    await request(ctx.app)
      .post(`/api/bookings/${bobBooking.body.booking.id}/cancel`)
      .set(...bearer(bob.token));

    const response = await request(ctx.app).get('/api/admin/revenue').set(...bearer(admin.token));

    expect(response.body).toMatchObject({ collected: 1500, refunded: 500, balance: 1000 });
    expect(
      response.body.transactions.map((t: { type: string; amount: number; user: { email: string } }) => [
        t.type,
        t.amount,
        t.user.email,
      ]),
    ).toEqual([
      ['refund', -500, bob.user.email],
      ['payment', 500, bob.user.email],
      ['payment', 1000, alice.user.email],
    ]);
    expect(response.body.transactions[0].description).toContain('Rock Night');
  });
});
