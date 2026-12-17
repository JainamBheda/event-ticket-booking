import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bearer,
  createAdmin,
  createEvent,
  eventPayload,
  registerUser,
  type AuthenticatedUser,
} from './helpers/fixtures';
import { createTestContext, type TestContext } from './helpers/testApp';

describe('POST /api/events (create event)', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  it('lets an admin create an event and returns every field', async () => {
    const payload = eventPayload({ code: 'rock-2030', price: 49.99, seatsAvailable: 250 });

    const response = await request(ctx.app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send(payload);

    expect(response.status).toBe(201);
    expect(response.body.event).toEqual({
      id: expect.any(Number),
      code: 'ROCK-2030',
      name: payload.name,
      venue: payload.venue,
      category: payload.category,
      startsAt: payload.startsAt,
      price: 49.99,
      seatsAvailable: 250,
      ticketTypes: [{ id: expect.any(Number), name: 'General', price: 49.99, seatsAvailable: 250 }],
      description: null,
      imageUrl: null,
      city: null,
      endsAt: null,
      source: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('normalises the start time to UTC', async () => {
    const event = await createEvent(ctx, admin.token, { startsAt: '2030-02-01T20:00:00+05:30' });

    expect(event.startsAt).toBe('2030-02-01T14:30:00.000Z');
  });

  it('rejects regular users with 403', async () => {
    const user = await registerUser(ctx);

    const response = await request(ctx.app)
      .post('/api/events')
      .set(...bearer(user.token))
      .send(eventPayload());

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const response = await request(ctx.app).post('/api/events').send(eventPayload());

    expect(response.status).toBe(401);
  });

  it('rejects a duplicate event code (case-insensitive) with 409', async () => {
    await createEvent(ctx, admin.token, { code: 'SHOW-1' });

    const response = await request(ctx.app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send(eventPayload({ code: 'show-1' }));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_CODE_TAKEN');
    expect(response.body.error.message).toContain('SHOW-1');
  });

  it('rejects an event that starts in the past with 400', async () => {
    const response = await request(ctx.app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send(eventPayload({ startsAt: '2029-12-31T12:00:00.000Z' }));

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ field: 'startsAt' }),
    ]);
  });

  it.each([
    ['code is missing', { code: undefined }],
    ['code has spaces or symbols', { code: 'BAD CODE!' }],
    ['name is blank', { name: ' ' }],
    ['venue is missing', { venue: undefined }],
    ['category is unknown', { category: 'opera-on-ice' }],
    ['start time is not a date', { startsAt: 'next friday' }],
    ['start time has no timezone', { startsAt: '2030-02-01T18:30' }],
    ['price is negative', { price: -1 }],
    ['price has more than two decimals', { price: 10.999 }],
    ['price is a string', { price: '10' }],
    ['seats is a fraction', { seatsAvailable: 10.5 }],
    ['seats is negative', { seatsAvailable: -5 }],
  ])('rejects the event with 400 when %s', async (_case, override) => {
    const response = await request(ctx.app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send({ ...eventPayload(), ...override });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/events (list upcoming events)', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  it('requires authentication', async () => {
    const response = await request(ctx.app).get('/api/events');

    expect(response.status).toBe(401);
  });

  it('returns upcoming events to any logged-in user, soonest first', async () => {
    await createEvent(ctx, admin.token, { name: 'Later', startsAt: '2030-03-01T10:00:00.000Z' });
    await createEvent(ctx, admin.token, { name: 'Sooner', startsAt: '2030-01-15T10:00:00.000Z' });
    const user = await registerUser(ctx);

    const response = await request(ctx.app).get('/api/events').set(...bearer(user.token));

    expect(response.status).toBe(200);
    expect(response.body.events.map((e: { name: string }) => e.name)).toEqual(['Sooner', 'Later']);
  });

  it('leaves out events that have already started', async () => {
    await createEvent(ctx, admin.token, { name: 'Past by then', startsAt: '2030-01-10T10:00:00.000Z' });
    await createEvent(ctx, admin.token, { name: 'Still upcoming', startsAt: '2030-02-10T10:00:00.000Z' });
    ctx.clock.set('2030-01-20T00:00:00.000Z');

    const response = await request(ctx.app).get('/api/events').set(...bearer(admin.token));

    expect(response.body.events.map((e: { name: string }) => e.name)).toEqual(['Still upcoming']);
  });
});

describe('PUT /api/events/:id (update event)', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  it('lets an admin update some of the details and keeps the rest', async () => {
    const event = await createEvent(ctx, admin.token, { name: 'Old name', price: 20 });
    ctx.clock.set('2030-01-02T00:00:00.000Z');

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ name: 'New name', price: 25.5, venue: 'Open Air Theatre' });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: event.id,
      code: event.code,
      name: 'New name',
      venue: 'Open Air Theatre',
      price: 25.5,
      seatsAvailable: event.seatsAvailable,
      createdAt: event.createdAt,
      updatedAt: '2030-01-02T00:00:00.000Z',
    });
  });

  it('rejects changing the code to one another event already uses with 409', async () => {
    await createEvent(ctx, admin.token, { code: 'TAKEN-1' });
    const event = await createEvent(ctx, admin.token, { code: 'MINE-1' });

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ code: 'taken-1' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_CODE_TAKEN');
  });

  it('allows an event to keep its own code', async () => {
    const event = await createEvent(ctx, admin.token, { code: 'MINE-2' });

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ code: 'mine-2', name: 'Renamed' });

    expect(response.status).toBe(200);
    expect(response.body.event.code).toBe('MINE-2');
  });

  it('rejects regular users with 403', async () => {
    const event = await createEvent(ctx, admin.token);
    const user = await registerUser(ctx);

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(user.token))
      .send({ name: 'Hacked' });

    expect(response.status).toBe(403);
  });

  it('returns 404 for an event that does not exist', async () => {
    const response = await request(ctx.app)
      .put('/api/events/9999')
      .set(...bearer(admin.token))
      .send({ name: 'Ghost' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('returns 400 for an id that is not a positive whole number', async () => {
    const response = await request(ctx.app)
      .put('/api/events/abc')
      .set(...bearer(admin.token))
      .send({ name: 'Whatever' });

    expect(response.status).toBe(400);
  });

  it.each([
    ['the body is empty', {}],
    ['seats are changed directly (use add-seats instead)', { seatsAvailable: 500 }],
    ['the start time moves into the past', { startsAt: '2029-06-01T10:00:00.000Z' }],
    ['the category is unknown', { category: 'unknown' }],
    ['the price is negative', { price: -10 }],
  ])('rejects the update with 400 when %s', async (_case, body) => {
    const event = await createEvent(ctx, admin.token);

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send(body);

    expect(response.status).toBe(400);
  });
});

describe('DELETE /api/events/:id', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
  });

  it('lets an admin delete an event so it no longer appears in the list', async () => {
    const event = await createEvent(ctx, admin.token);

    const response = await request(ctx.app).delete(`/api/events/${event.id}`).set(...bearer(admin.token));
    const list = await request(ctx.app).get('/api/events').set(...bearer(admin.token));

    expect(response.status).toBe(204);
    expect(list.body.events).toEqual([]);
  });

  it('rejects regular users with 403 and keeps the event', async () => {
    const event = await createEvent(ctx, admin.token);
    const user = await registerUser(ctx);

    const response = await request(ctx.app).delete(`/api/events/${event.id}`).set(...bearer(user.token));
    const list = await request(ctx.app).get('/api/events').set(...bearer(admin.token));

    expect(response.status).toBe(403);
    expect(list.body.events).toHaveLength(1);
  });

  it('returns 404 for an event that does not exist', async () => {
    const response = await request(ctx.app).delete('/api/events/9999').set(...bearer(admin.token));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });
});
