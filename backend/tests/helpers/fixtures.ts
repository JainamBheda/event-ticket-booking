import bcrypt from 'bcryptjs';
import request from 'supertest';
import { SqliteUserRepository } from '../../src/repositories/userRepository';
import type { TestContext } from './testApp';

let sequence = 0;
function next(): number {
  sequence += 1;
  return sequence;
}

export interface AuthenticatedUser {
  token: string;
  user: { id: number; name: string; email: string; role: 'user' | 'admin' };
}

interface RegisterOptions {
  name?: string;
  email?: string;
  password?: string;
  /** Top up the new wallet with this many rupees (false = leave it empty). Default: ₹1,00,000. */
  fundWallet?: number | false;
}

/** Registers a regular user through the API (with a funded wallet by default) and returns their token. */
export async function registerUser(
  ctx: TestContext,
  { fundWallet = 100_000, ...overrides }: RegisterOptions = {},
): Promise<AuthenticatedUser> {
  const n = next();
  const response = await request(ctx.app)
    .post('/api/auth/register')
    .send({ name: `User ${n}`, email: `user${n}@example.com`, password: 'password-123', ...overrides });
  if (response.status !== 201) throw new Error(`registerUser failed: ${JSON.stringify(response.body)}`);
  if (fundWallet !== false) await topUpWallet(ctx, response.body.token, fundWallet);
  return response.body;
}

/** Adds demo money to a user's wallet through the API. */
export async function topUpWallet(ctx: TestContext, token: string, amount: number): Promise<void> {
  const response = await request(ctx.app)
    .post('/api/wallet/top-up')
    .set('Authorization', `Bearer ${token}`)
    .send({ amount });
  if (response.status !== 201) throw new Error(`topUpWallet failed: ${JSON.stringify(response.body)}`);
}

/** Inserts an admin directly (admins can't self-register) and logs in through the API. */
export async function createAdmin(ctx: TestContext): Promise<AuthenticatedUser> {
  const n = next();
  const email = `admin${n}@example.com`;
  const password = 'admin-password-1';
  new SqliteUserRepository(ctx.db).create({
    name: `Admin ${n}`,
    email,
    passwordHash: await bcrypt.hash(password, 4),
    role: 'admin',
    createdAt: ctx.clock.now().toISOString(),
  });
  const response = await request(ctx.app).post('/api/auth/login').send({ email, password });
  if (response.status !== 200) throw new Error(`createAdmin failed: ${JSON.stringify(response.body)}`);
  return response.body;
}

export interface EventPayload {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  price: number;
  seatsAvailable: number;
  description?: string | null;
  imageUrl?: string | null;
  city?: string | null;
  endsAt?: string | null;
}

/** A valid event payload (one month after the test clock's "now"); override any field. */
export function eventPayload(overrides: Partial<EventPayload> = {}): EventPayload {
  const n = next();
  return {
    code: `EVT-${n}`,
    name: `Sample Event ${n}`,
    venue: 'City Arena',
    category: 'concert',
    startsAt: '2030-02-01T18:30:00.000Z',
    price: 49.99,
    seatsAvailable: 100,
    ...overrides,
  };
}

/** Creates an event through the API as an admin and returns the created event. */
export async function createEvent(
  ctx: TestContext,
  adminToken: string,
  overrides: Partial<EventPayload> = {},
) {
  const response = await request(ctx.app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(eventPayload(overrides));
  if (response.status !== 201) throw new Error(`createEvent failed: ${JSON.stringify(response.body)}`);
  return response.body.event;
}

/** Books tickets through the API and returns the raw response. */
export function bookTickets(ctx: TestContext, token: string, eventId: number, tickets: unknown) {
  return request(ctx.app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', `Bearer ${token}`)
    .send({ tickets });
}

/** Reads an event's current seat count straight from the database. */
export function seatsOf(ctx: TestContext, eventId: number): number {
  const row = ctx.db.prepare('SELECT seats_available FROM events WHERE id = ?').get(eventId);
  return Number(row?.seats_available);
}

/** Counts stored bookings for an event. */
export function bookingCount(ctx: TestContext, eventId: number): number {
  const row = ctx.db.prepare('SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?').get(eventId);
  return Number(row?.count);
}

export function bearer(token: string): [string, string] {
  return ['Authorization', `Bearer ${token}`];
}
