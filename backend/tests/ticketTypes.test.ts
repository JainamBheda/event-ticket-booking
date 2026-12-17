import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bearer,
  bookTickets,
  createAdmin,
  createEvent,
  eventPayload,
  registerUser,
  seatsOf,
  type AuthenticatedUser,
} from './helpers/fixtures';
import { createTestContext, type TestContext } from './helpers/testApp';

interface TicketTypeBody {
  id: number;
  name: string;
  price: number;
  seatsAvailable: number;
}

describe('ticket types', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let user: AuthenticatedUser;

  beforeEach(async () => {
    ctx = createTestContext();
    admin = await createAdmin(ctx);
    user = await registerUser(ctx);
  });

  function createWithTypes(ticketTypes: unknown, overrides: object = {}) {
    const { price: _price, seatsAvailable: _seats, ...payload } = eventPayload();
    return request(ctx.app)
      .post('/api/events')
      .set(...bearer(admin.token))
      .send({ ...payload, ticketTypes, ...overrides });
  }

  async function threeTierEvent() {
    const response = await createWithTypes([
      { name: 'Gold', price: 999, seatsAvailable: 20 },
      { name: 'Silver', price: 499, seatsAvailable: 50 },
      { name: 'Diamond', price: 1999, seatsAvailable: 5 },
    ]);
    const event = response.body.event;
    const type = (name: string) => event.ticketTypes.find((t: TicketTypeBody) => t.name === name) as TicketTypeBody;
    return { event, silver: type('Silver'), gold: type('Gold'), diamond: type('Diamond') };
  }

  function book(eventId: number, tickets: number, ticketTypeId?: number, token = user.token) {
    return request(ctx.app)
      .post(`/api/events/${eventId}/book`)
      .set(...bearer(token))
      .send({ tickets, ticketTypeId });
  }

  async function getEvent(id: number) {
    return (await request(ctx.app).get(`/api/events/${id}`).set(...bearer(user.token))).body.event;
  }

  describe('creating', () => {
    it('lists the types cheapest first, with the event showing the lowest price and total seats', async () => {
      const { event } = await threeTierEvent();

      expect(event.ticketTypes.map((t: TicketTypeBody) => [t.name, t.price, t.seatsAvailable])).toEqual([
        ['Silver', 499, 50],
        ['Gold', 999, 20],
        ['Diamond', 1999, 5],
      ]);
      expect(event).toMatchObject({ price: 499, seatsAvailable: 75 });
    });

    it('gives an event created with a single price one "General" type', async () => {
      const event = await createEvent(ctx, admin.token, { price: 250, seatsAvailable: 40 });

      expect(event.ticketTypes).toEqual([{ id: expect.any(Number), name: 'General', price: 250, seatsAvailable: 40 }]);
    });

    it.each([
      ['the list is empty', []],
      ['two types share a name', [{ name: 'VIP', price: 1, seatsAvailable: 1 }, { name: 'vip', price: 2, seatsAvailable: 1 }]],
      ['a type has no name', [{ name: ' ', price: 1, seatsAvailable: 1 }]],
      ['a type has no seats', [{ name: 'VIP', price: 1 }]],
      ['there are more than 6 types', Array.from({ length: 7 }, (_, i) => ({ name: `T${i}`, price: 1, seatsAvailable: 1 }))],
    ])('rejects ticket types when %s', async (_case, ticketTypes) => {
      const response = await createWithTypes(ticketTypes);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('needs either a price with seats, or ticket types, but not both', async () => {
      const both = await createWithTypes([{ name: 'VIP', price: 1, seatsAvailable: 1 }], { price: 10, seatsAvailable: 5 });
      const { price: _p, seatsAvailable: _s, ...withNeither } = eventPayload();
      const neither = await request(ctx.app).post('/api/events').set(...bearer(admin.token)).send(withNeither);

      expect(both.status).toBe(400);
      expect(both.body.error.details[0].field).toBe('ticketTypes');
      expect(neither.status).toBe(400);
      expect(neither.body.error.details.map((d: { field: string }) => d.field)).toEqual(['price', 'seatsAvailable']);
    });
  });

  describe('booking', () => {
    it('charges the chosen type and takes seats from it alone', async () => {
      const { event, gold } = await threeTierEvent();

      const response = await book(event.id, 2, gold.id);
      const after = await getEvent(event.id);

      expect(response.status).toBe(201);
      expect(response.body.booking).toMatchObject({
        ticketType: { id: gold.id, name: 'Gold' },
        unitPrice: 999,
        totalPrice: 1998,
      });
      expect(after.ticketTypes.find((t: TicketTypeBody) => t.id === gold.id).seatsAvailable).toBe(18);
      expect(after.seatsAvailable).toBe(73);
      const wallet = await request(ctx.app).get('/api/wallet').set(...bearer(user.token));
      expect(wallet.body.transactions[0].description).toContain('Gold');
    });

    it('asks which type when the event has several', async () => {
      const { event } = await threeTierEvent();

      const response = await book(event.id, 1);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('TICKET_TYPE_REQUIRED');
    });

    it("rejects a type that is not the event's", async () => {
      const { silver } = await threeTierEvent();
      const other = await createEvent(ctx, admin.token);

      const response = await book(other.id, 1, silver.id);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('TICKET_TYPE_NOT_FOUND');
    });

    it('reports a sold-out type while others still have seats', async () => {
      const { event, diamond } = await threeTierEvent();
      await book(event.id, 5, diamond.id);
      const other = await registerUser(ctx);

      const soldOut = await book(event.id, 1, diamond.id, other.token);
      const tooMany = await book(event.id, 6, diamond.id, other.token);

      expect(soldOut.status).toBe(409);
      expect(soldOut.body.error).toMatchObject({ code: 'SOLD_OUT', message: 'Diamond tickets are sold out' });
      expect(tooMany.body.error.code).toBe('SOLD_OUT');
    });

    it('says how many seats of the type are left', async () => {
      const { event, diamond } = await threeTierEvent();

      const response = await book(event.id, 6, diamond.id);

      expect(response.status).toBe(409);
      expect(response.body.error).toMatchObject({
        code: 'INSUFFICIENT_SEATS',
        message: 'Not enough seats: only 5 seats are available for Diamond tickets',
      });
    });

    it('returns cancelled tickets to their type', async () => {
      const { event, gold } = await threeTierEvent();
      const booked = await book(event.id, 3, gold.id);

      await request(ctx.app).post(`/api/bookings/${booked.body.booking.id}/cancel`).set(...bearer(user.token));

      const after = await getEvent(event.id);
      expect(after.ticketTypes.find((t: TicketTypeBody) => t.id === gold.id).seatsAvailable).toBe(20);
      expect(after.seatsAvailable).toBe(75);
    });
  });

  describe('ticket limits', () => {
    it('allows at most 10 tickets in one booking', async () => {
      const event = await createEvent(ctx, admin.token, { seatsAvailable: 100 });

      const response = await bookTickets(ctx, user.token, event.id, 11);

      expect(response.status).toBe(400);
      expect(response.body.error.message).toContain('at most 10 tickets');
      expect(seatsOf(ctx, event.id)).toBe(100);
    });

    it('allows a customer at most 10 tickets per event across bookings', async () => {
      const event = await createEvent(ctx, admin.token, { seatsAvailable: 100 });
      await bookTickets(ctx, user.token, event.id, 6);

      const over = await bookTickets(ctx, user.token, event.id, 5);
      const fits = await bookTickets(ctx, user.token, event.id, 4);
      const full = await bookTickets(ctx, user.token, event.id, 1);

      expect(over.status).toBe(409);
      expect(over.body.error).toMatchObject({
        code: 'TICKET_LIMIT_REACHED',
        message: 'You can have at most 10 tickets for this event. You already have 6, so you can book 4 more.',
      });
      expect(fits.status).toBe(201);
      expect(full.body.error.message).toBe('You already have the maximum of 10 tickets for this event');
      expect(seatsOf(ctx, event.id)).toBe(90);
    });

    it('frees the allowance when a booking is cancelled, and counts each customer separately', async () => {
      const event = await createEvent(ctx, admin.token, { seatsAvailable: 100 });
      const first = await bookTickets(ctx, user.token, event.id, 10);
      const other = await registerUser(ctx);

      expect((await bookTickets(ctx, other.token, event.id, 10)).status).toBe(201);
      await request(ctx.app).post(`/api/bookings/${first.body.booking.id}/cancel`).set(...bearer(user.token));
      expect((await bookTickets(ctx, user.token, event.id, 10)).status).toBe(201);
    });
  });

  describe('updating', () => {
    function update(id: number, body: object) {
      return request(ctx.app).put(`/api/events/${id}`).set(...bearer(admin.token)).send(body);
    }

    it('renames and re-prices types and adds new ones, keeping what was already paid', async () => {
      const { event, gold } = await threeTierEvent();
      const booked = await book(event.id, 1, gold.id);

      const response = await update(event.id, {
        ticketTypes: [
          { id: gold.id, name: 'Gold Plus', price: 1200 },
          { name: 'Student', price: 199, seatsAvailable: 30 },
        ],
      });

      expect(response.status).toBe(200);
      expect(response.body.event.ticketTypes.map((t: TicketTypeBody) => [t.name, t.price, t.seatsAvailable])).toEqual([
        ['Student', 199, 30],
        ['Silver', 499, 50],
        ['Gold Plus', 1200, 19],
        ['Diamond', 1999, 5],
      ]);
      expect(response.body.event).toMatchObject({ price: 199, seatsAvailable: 104 });
      const mine = await request(ctx.app).get('/api/bookings/me').set(...bearer(user.token));
      expect(mine.body.bookings[0]).toMatchObject({ id: booked.body.booking.id, unitPrice: 999 });
    });

    it('changes the price of a single-type event with `price`', async () => {
      const event = await createEvent(ctx, admin.token, { price: 100 });

      const response = await update(event.id, { price: 150 });

      expect(response.body.event).toMatchObject({ price: 150, ticketTypes: [{ name: 'General', price: 150 }] });
    });

    it.each([
      ['`price` is used on an event with several types', () => ({ price: 10 }), 'price'],
      ['an existing type is given seats', (ids: number[]) => ({ ticketTypes: [{ id: ids[0], name: 'Silver', price: 1, seatsAvailable: 9 }] }), 'ticketTypes.0.seatsAvailable'],
      ['a renamed type clashes with another', (ids: number[]) => ({ ticketTypes: [{ id: ids[0], name: 'gold', price: 1 }] }), 'ticketTypes'],
      ['a type id belongs to another event', () => ({ ticketTypes: [{ id: 9999, name: 'X', price: 1 }] }), 'ticketTypes'],
      ['there would be more than 6 types', () => ({ ticketTypes: ['A', 'B', 'C', 'D'].map((name) => ({ name, price: 1, seatsAvailable: 1 })) }), 'ticketTypes'],
    ])('rejects the update when %s, changing nothing', async (_case, body, field) => {
      const { event, silver } = await threeTierEvent();

      const response = await update(event.id, { name: 'Renamed', ...body([silver.id]) });

      expect(response.status).toBe(400);
      expect(response.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
      const after = await getEvent(event.id);
      expect(after.name).toBe(event.name);
      expect(after.ticketTypes).toEqual(event.ticketTypes);
    });
  });

  describe('adding seats', () => {
    function addSeats(id: number, body: object) {
      return request(ctx.app).post(`/api/events/${id}/add-seats`).set(...bearer(admin.token)).send(body);
    }

    it('adds seats to the chosen type', async () => {
      const { event, diamond } = await threeTierEvent();

      const response = await addSeats(event.id, { seats: 10, ticketTypeId: diamond.id });

      expect(response.status).toBe(200);
      expect(response.body.event.ticketTypes.find((t: TicketTypeBody) => t.id === diamond.id).seatsAvailable).toBe(15);
      expect(response.body.event.seatsAvailable).toBe(85);
    });

    it('needs the type when the event has several, and rejects an unknown one', async () => {
      const { event } = await threeTierEvent();

      expect((await addSeats(event.id, { seats: 10 })).body.error.code).toBe('TICKET_TYPE_REQUIRED');
      expect((await addSeats(event.id, { seats: 10, ticketTypeId: 9999 })).status).toBe(404);
    });
  });
});
