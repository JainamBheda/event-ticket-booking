import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { bearer, createAdmin, createEvent, type AuthenticatedUser } from './helpers/fixtures';
import { createTestContext, type TestContext } from './helpers/testApp';

describe('GET /api/events/search', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;

  /** Runs a search and returns just the names of the matching events, in order. */
  async function searchNames(query: Record<string, string>): Promise<string[]> {
    const response = await request(ctx.app)
      .get('/api/events/search')
      .query(query)
      .set(...bearer(admin.token));
    expect(response.status).toBe(200);
    return response.body.events.map((event: { name: string }) => event.name);
  }

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    await createEvent(ctx, admin.token, {
      name: 'Coldplay Live',
      venue: 'Wankhede Stadium',
      category: 'concert',
      startsAt: '2030-02-10T14:00:00.000Z',
      price: 80,
    });
    await createEvent(ctx, admin.token, {
      name: 'JS Conf India',
      venue: 'Bangalore Convention Centre',
      category: 'conference',
      startsAt: '2030-03-05T04:00:00.000Z',
      price: 150,
    });
    await createEvent(ctx, admin.token, {
      name: 'IPL Final',
      venue: 'Wankhede Stadium',
      category: 'sports',
      startsAt: '2030-05-20T14:00:00.000Z',
      price: 40,
    });
    await createEvent(ctx, admin.token, {
      name: 'Hamlet',
      venue: 'Prithvi Theatre',
      category: 'theatre',
      startsAt: '2030-02-25T19:00:00.000Z',
      price: 25.5,
    });
  });

  it('requires authentication', async () => {
    const response = await request(ctx.app).get('/api/events/search');

    expect(response.status).toBe(401);
  });

  it('returns every upcoming event, soonest first, when no filter is given', async () => {
    expect(await searchNames({})).toEqual(['Coldplay Live', 'Hamlet', 'JS Conf India', 'IPL Final']);
  });

  it('matches part of the name, ignoring case', async () => {
    expect(await searchNames({ name: 'COLD' })).toEqual(['Coldplay Live']);
  });

  it('matches part of the venue, ignoring case', async () => {
    expect(await searchNames({ venue: 'wankhede' })).toEqual(['Coldplay Live', 'IPL Final']);
  });

  it('filters by category', async () => {
    expect(await searchNames({ category: 'sports' })).toEqual(['IPL Final']);
  });

  it('filters by a date range, including the whole of the end date', async () => {
    expect(await searchNames({ from: '2030-02-01', to: '2030-02-25' })).toEqual([
      'Coldplay Live',
      'Hamlet',
    ]);
  });

  it('accepts full ISO date-times for the date range', async () => {
    expect(
      await searchNames({ from: '2030-02-10T15:00:00.000Z', to: '2030-03-31T00:00:00.000Z' }),
    ).toEqual(['Hamlet', 'JS Conf India']);
  });

  it('filters by a price range (inclusive)', async () => {
    expect(await searchNames({ minPrice: '40', maxPrice: '80' })).toEqual(['Coldplay Live', 'IPL Final']);
  });

  it('combines several filters', async () => {
    expect(await searchNames({ venue: 'wankhede', maxPrice: '50' })).toEqual(['IPL Final']);
  });

  it('ignores empty filter values', async () => {
    expect(await searchNames({ name: '', category: '', minPrice: '' })).toHaveLength(4);
  });

  it('treats % and _ in the text as literal characters, not wildcards', async () => {
    expect(await searchNames({ name: '%' })).toEqual([]);
    expect(await searchNames({ name: '_' })).toEqual([]);
  });

  it('never returns events that have already started', async () => {
    ctx.clock.set('2030-02-20T00:00:00.000Z');

    expect(await searchNames({ venue: 'wankhede' })).toEqual(['IPL Final']);
  });

  it.each([
    ['the category is unknown', { category: 'opera' }],
    ['minPrice is not a number', { minPrice: 'cheap' }],
    ['maxPrice is negative', { maxPrice: '-5' }],
    ['from is not a date', { from: 'yesterday' }],
    ['from is after to', { from: '2030-03-01', to: '2030-02-01' }],
    ['minPrice is greater than maxPrice', { minPrice: '100', maxPrice: '10' }],
  ])('rejects the search with 400 when %s', async (_case, query) => {
    const response = await request(ctx.app)
      .get('/api/events/search')
      .query(query)
      .set(...bearer(admin.token));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
