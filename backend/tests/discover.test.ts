import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, createAdmin, createEvent, registerUser, type AuthenticatedUser } from './helpers/fixtures';
import { createTestContext, type TestContext } from './helpers/testApp';

describe('event details for discovery', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let user: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    user = await registerUser(ctx);
  });

  it('stores a description, poster, city and end time with the event', async () => {
    const event = await createEvent(ctx, admin.token, {
      description: '  Two stages, ten bands.  ',
      imageUrl: 'https://images.example.com/poster.jpg',
      city: 'Mumbai',
      startsAt: '2030-02-01T12:00:00.000Z',
      endsAt: '2030-02-01T18:00:00+05:30',
    });

    expect(event).toMatchObject({
      description: 'Two stages, ten bands.',
      imageUrl: 'https://images.example.com/poster.jpg',
      city: 'Mumbai',
      endsAt: '2030-02-01T12:30:00.000Z',
      source: null,
    });
  });

  it.each([
    ['the image is not a web address', { imageUrl: 'javascript:alert(1)' }, 'imageUrl'],
    ['the description is too long', { description: 'x'.repeat(2001) }, 'description'],
    ['the end time is not a date', { endsAt: 'tomorrow' }, 'endsAt'],
    ['the event ends before it starts', { startsAt: '2030-02-01T12:00:00Z', endsAt: '2030-02-01T11:00:00Z' }, 'endsAt'],
  ])('rejects an event where %s', async (_case, overrides, field) => {
    const response = await request(ctx.app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send({
        code: 'DETAIL-1',
        name: 'Detail',
        venue: 'Hall',
        category: 'concert',
        startsAt: '2030-02-01T12:00:00Z',
        price: 10,
        seatsAvailable: 10,
        ...overrides,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
  });

  it('lets an admin change and clear the details', async () => {
    const event = await createEvent(ctx, admin.token, { city: 'Pune', description: 'Old' });

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ city: 'Mumbai', description: '', imageUrl: null });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ city: 'Mumbai', description: null, imageUrl: null });
  });

  it('rejects moving the end time before the existing start time', async () => {
    const event = await createEvent(ctx, admin.token, { startsAt: '2030-02-01T12:00:00Z' });

    const response = await request(ctx.app)
      .put(`/api/events/${event.id}`)
      .set(...bearer(admin.token))
      .send({ endsAt: '2030-02-01T10:00:00Z' });

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe('endsAt');
  });

  it('returns one event by id for its page, and 404 for an unknown id', async () => {
    const event = await createEvent(ctx, admin.token, { name: 'Detail page', city: 'Pune' });

    const found = await request(ctx.app).get(`/api/events/${event.id}`).set(...bearer(user.token));
    const missing = await request(ctx.app).get('/api/events/9999').set(...bearer(user.token));

    expect(found.status).toBe(200);
    expect(found.body.event).toMatchObject({ id: event.id, name: 'Detail page', city: 'Pune' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('lists the cities with upcoming events, busiest first, ignoring case and past events', async () => {
    await createEvent(ctx, admin.token, { city: 'Mumbai' });
    await createEvent(ctx, admin.token, { city: 'mumbai' });
    await createEvent(ctx, admin.token, { city: 'Pune' });
    await createEvent(ctx, admin.token, { city: 'Goa', startsAt: '2030-01-02T00:00:00Z' });
    await createEvent(ctx, admin.token, {});
    ctx.clock.set('2030-01-03T00:00:00Z');

    const response = await request(ctx.app).get('/api/events/cities').set(...bearer(user.token));

    expect(response.status).toBe(200);
    expect(response.body.cities).toEqual([
      { city: 'Mumbai', events: 2 },
      { city: 'Pune', events: 1 },
    ]);
  });

  it('finds events by city, whatever the case', async () => {
    await createEvent(ctx, admin.token, { name: 'In Mumbai', city: 'Mumbai' });
    await createEvent(ctx, admin.token, { name: 'In Pune', city: 'Pune' });

    const response = await request(ctx.app).get('/api/events/search?city=MUMBAI').set(...bearer(user.token));

    expect(response.body.events.map((e: { name: string }) => e.name)).toEqual(['In Mumbai']);
  });
});
