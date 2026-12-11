import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, registerUser, type AuthenticatedUser } from './helpers/fixtures';
import { createTestContext, TEST_NOW, type TestContext } from './helpers/testApp';

describe('wallet', () => {
  let ctx: TestContext;
  let user: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    user = await registerUser(ctx, { fundWallet: false });
  });

  function topUp(token: string, amount: unknown) {
    return request(ctx.app).post('/api/wallet/top-up').set(...bearer(token)).send({ amount });
  }

  function getWallet(token: string) {
    return request(ctx.app).get('/api/wallet').set(...bearer(token));
  }

  it('requires authentication', async () => {
    expect((await request(ctx.app).get('/api/wallet')).status).toBe(401);
    expect((await request(ctx.app).post('/api/wallet/top-up').send({ amount: 100 })).status).toBe(401);
  });

  it('starts empty for a new user', async () => {
    const response = await getWallet(user.token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ balance: 0, transactions: [] });
  });

  it('adds demo money and records the top-up', async () => {
    const response = await topUp(user.token, 2000);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      balance: 2000,
      transaction: {
        id: expect.any(Number),
        type: 'top_up',
        amount: 2000,
        balanceAfter: 2000,
        description: 'Added money to wallet',
        bookingId: null,
        createdAt: TEST_NOW.toISOString(),
      },
    });
  });

  it('accumulates top-ups and lists the history newest first', async () => {
    await topUp(user.token, 2000);
    ctx.clock.set('2030-01-01T13:00:00.000Z');
    await topUp(user.token, 5000.5);

    const response = await getWallet(user.token);

    expect(response.body.balance).toBe(7000.5);
    expect(response.body.transactions.map((t: { amount: number }) => t.amount)).toEqual([5000.5, 2000]);
    expect(response.body.transactions[0].balanceAfter).toBe(7000.5);
  });

  it("keeps each user's wallet private", async () => {
    const other = await registerUser(ctx, { fundWallet: false });
    await topUp(user.token, 5000);

    const response = await getWallet(other.token);

    expect(response.body).toEqual({ balance: 0, transactions: [] });
  });

  it.each([
    ['zero', 0],
    ['a negative amount', -100],
    ['more than two decimals', 10.999],
    ['a string', '2000'],
    ['more than the ₹1,00,000 top-up limit', 100000.01],
    ['nothing', undefined],
  ])('rejects %s with 400 and leaves the balance unchanged', async (_case, amount) => {
    await topUp(user.token, 1000);

    const response = await topUp(user.token, amount);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect((await getWallet(user.token)).body.balance).toBe(1000);
  });
});
