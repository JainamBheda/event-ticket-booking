import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seedDatabase } from '../src/db/seedData';
import { createTestContext, type TestContext } from './helpers/testApp';

const adminAccount = { name: 'Admin', email: 'Admin@Example.com', password: 'admin-pass-1' };

describe('seedDatabase', () => {
  let ctx: TestContext;

  beforeEach(() => {
    ctx = createTestContext();
  });

  async function loginAsAdmin() {
    return request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: adminAccount.password });
  }

  it('creates an admin account that can log in', async () => {
    await seedDatabase(ctx.db, { admin: adminAccount, bcryptRounds: 4, now: ctx.clock.now() });

    const login = await loginAsAdmin();

    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('admin');
  });

  it('adds demo events in the future', async () => {
    const summary = await seedDatabase(ctx.db, {
      admin: adminAccount,
      bcryptRounds: 4,
      now: ctx.clock.now(),
    });
    const token = (await loginAsAdmin()).body.token;

    const events = await request(ctx.app).get('/api/events').set('Authorization', `Bearer ${token}`);

    expect(summary.eventsCreated).toBeGreaterThan(0);
    expect(events.body.events).toHaveLength(summary.eventsCreated);
  });

  it('is safe to run more than once', async () => {
    const options = { admin: adminAccount, bcryptRounds: 4, now: ctx.clock.now() };
    await seedDatabase(ctx.db, options);

    const second = await seedDatabase(ctx.db, options);

    expect(second).toEqual({ adminCreated: false, eventsCreated: 0 });
    expect(ctx.db.prepare('SELECT COUNT(*) AS count FROM users').get()?.count).toBe(1);
  });

  it('promotes an existing account with the admin email to admin', async () => {
    await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Admin', email: 'admin@example.com', password: adminAccount.password });

    const summary = await seedDatabase(ctx.db, { admin: adminAccount, bcryptRounds: 4, now: ctx.clock.now() });
    const login = await loginAsAdmin();

    expect(summary.adminCreated).toBe(false);
    expect(login.body.user.role).toBe('admin');
  });
});
