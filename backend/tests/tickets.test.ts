import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TicketCodes } from '../src/tickets/ticketCodes';
import { bearer, bookTickets, createAdmin, createEvent, registerUser, type AuthenticatedUser } from './helpers/fixtures';
import { createTestContext, TEST_APP_URL, TEST_JWT_SECRET, type TestContext } from './helpers/testApp';

const codes = new TicketCodes(TEST_JWT_SECRET);

describe('e-tickets', () => {
  let ctx: TestContext;
  let admin: AuthenticatedUser;
  let user: AuthenticatedUser;
  let event: { id: number; name: string };

  beforeEach(async () => {
    ctx = createTestContext({ emailTickets: true });
    admin = await createAdmin(ctx);
    user = await registerUser(ctx, { name: 'Asha Patel' });
    event = await createEvent(ctx, admin.token, { name: 'Sunset <Sound> Festival', price: 1200, seatsAvailable: 50 });
  });

  afterEach(async () => {
    await ctx.ticketService.settled();
    vi.restoreAllMocks();
  });

  async function book(tickets = 2, token = user.token) {
    const response = await bookTickets(ctx, token, event.id, tickets);
    await ctx.ticketService.settled();
    return response;
  }

  describe('emailed after booking', () => {
    it('is skipped when switched off', async () => {
      const quiet = createTestContext();
      const quietAdmin = await createAdmin(quiet);
      const quietUser = await registerUser(quiet);
      const quietEvent = await createEvent(quiet, quietAdmin.token);

      const response = await bookTickets(quiet, quietUser.token, quietEvent.id, 1);
      await quiet.ticketService.settled();

      expect(response.body.ticketEmailedTo).toBeNull();
      expect(quiet.mailer.sent).toHaveLength(0);
    });

    it('sends the ticket as a PDF to the customer', async () => {
      const response = await book();
      const bookingId = response.body.booking.id;

      expect(response.body.ticketEmailedTo).toBe(user.user.email);
      expect(ctx.mailer.sent).toHaveLength(1);
      const [mail] = ctx.mailer.sent;
      expect(mail.to).toBe(user.user.email);
      expect(mail.subject).toMatch(/^Your tickets: Sunset <Sound> Festival - /);
      expect(mail.text).toContain('Hi Asha,');
      expect(mail.text).toContain('2 x tickets');
      expect(mail.text).toContain('INR 2,400.00');
      expect(mail.text).toContain(`${TEST_APP_URL}/tickets/${codes.codeFor(response.body.booking)}`);
      expect(mail.text).toContain('NOT VALID FOR ENTRY');
      expect(mail.html).toContain('Sunset &#60;Sound&#62; Festival');
      expect(mail.html).not.toContain('<Sound>');
      expect(mail.attachments).toEqual([
        { filename: `ticket-${bookingId}.pdf`, content: expect.any(Buffer), contentType: 'application/pdf' },
      ]);
      expect(mail.attachments?.[0].content.subarray(0, 5).toString()).toBe('%PDF-');
    });

    it('also sends it when a held booking is paid for', async () => {
      const held = await request(ctx.app).post(`/api/events/${event.id}/hold`).set(...bearer(user.token)).send({ tickets: 1 });
      expect(ctx.mailer.sent).toHaveLength(0);

      const paid = await request(ctx.app).post(`/api/holds/${held.body.hold.id}/confirm`).set(...bearer(user.token));
      await ctx.ticketService.settled();

      expect(paid.body.ticketEmailedTo).toBe(user.user.email);
      expect(ctx.mailer.sent).toHaveLength(1);
    });

    it('does not claim an email went out when mail is only kept locally', async () => {
      ctx.mailer.delivers = false;

      const response = await book();

      expect(response.body.ticketEmailedTo).toBeNull();
    });

    it('still books when the email fails, and logs the failure', async () => {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      ctx.mailer.failWith = new Error('SMTP is down');

      const response = await book();

      expect(response.status).toBe(201);
      expect(logged).toHaveBeenCalledWith(
        expect.stringContaining(`booking #${response.body.booking.id}`),
        expect.objectContaining({ message: 'SMTP is down' }),
      );
    });
  });

  describe('GET /api/bookings/:id/ticket.pdf', () => {
    const pdf = (id: number, token = user.token) =>
      request(ctx.app)
        .get(`/api/bookings/${id}/ticket.pdf`)
        .set(...bearer(token))
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        });

    it('downloads the ticket for the owner', async () => {
      const { body } = await book();

      const response = await pdf(body.booking.id);

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toBe(`attachment; filename=ticket-${body.booking.id}.pdf`);
      const file = response.body as Buffer;
      expect(file.subarray(0, 5).toString()).toBe('%PDF-');
      expect(file.subarray(-8).toString()).toContain('%%EOF');
    });

    it("refuses other people's bookings, cancelled bookings and missing ones", async () => {
      const { body } = await book();
      const other = await registerUser(ctx);

      expect((await pdf(body.booking.id, other.token)).status).toBe(403);
      expect((await pdf(9999)).status).toBe(404);
      await request(ctx.app).post(`/api/bookings/${body.booking.id}/cancel`).set(...bearer(user.token));
      const cancelled = await request(ctx.app).get(`/api/bookings/${body.booking.id}/ticket.pdf`).set(...bearer(user.token));
      expect(cancelled.status).toBe(409);
      expect(cancelled.body.error.code).toBe('BOOKING_CANCELLED');
      expect((await request(ctx.app).get(`/api/bookings/${body.booking.id}/ticket.pdf`)).status).toBe(401);
    });
  });

  describe('POST /api/bookings/:id/send-ticket', () => {
    it('emails the ticket again on request', async () => {
      const { body } = await book();

      const response = await request(ctx.app).post(`/api/bookings/${body.booking.id}/send-ticket`).set(...bearer(user.token));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ sentTo: user.user.email, delivered: true });
      expect(ctx.mailer.sent).toHaveLength(2);
    });

    it('says clearly when the mail server fails, and logs the reason for whoever runs the app', async () => {
      const { body } = await book();
      await ctx.ticketService.settled();
      const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      ctx.mailer.failWith = new Error('Mail command failed: 502 5.7.0 Please authenticate first');

      const response = await request(ctx.app).post(`/api/bookings/${body.booking.id}/send-ticket`).set(...bearer(user.token));

      expect(response.status).toBe(502);
      expect(response.body.error).toEqual({
        code: 'EMAIL_FAILED',
        message: 'The email service is not working right now. Download the e-ticket instead, or try again later.',
      });
      expect(logged).toHaveBeenCalledWith(
        expect.stringContaining(`booking #${body.booking.id}`),
        expect.objectContaining({ message: expect.stringContaining('Please authenticate first') }),
      );
    });

    it("refuses other people's bookings", async () => {
      const { body } = await book();
      const other = await registerUser(ctx);

      const response = await request(ctx.app).post(`/api/bookings/${body.booking.id}/send-ticket`).set(...bearer(other.token));

      expect(response.status).toBe(403);
      expect(ctx.mailer.sent).toHaveLength(1);
    });
  });

  describe('GET /api/tickets/:code (public ticket check)', () => {
    it('confirms a genuine ticket without logging in, revealing nothing private', async () => {
      const { body } = await book(3);
      const code = codes.codeFor(body.booking);

      const response = await request(ctx.app).get(`/api/tickets/${code}`);

      expect(response.status).toBe(200);
      expect(response.body.ticket).toEqual({
        code,
        bookingId: body.booking.id,
        status: 'confirmed',
        holder: 'Asha P.',
        tickets: 3,
        ticketTypeName: null,
        event: {
          name: event.name,
          venue: expect.any(String),
          city: null,
          startsAt: expect.any(String),
          endsAt: null,
        },
      });
      expect(JSON.stringify(response.body)).not.toContain(user.user.email);
      expect(JSON.stringify(response.body)).not.toContain('Patel');
    });

    it('accepts the code in lower case and shows cancelled tickets as cancelled', async () => {
      const { body } = await book();
      await request(ctx.app).post(`/api/bookings/${body.booking.id}/cancel`).set(...bearer(user.token));

      const response = await request(ctx.app).get(`/api/tickets/${codes.codeFor(body.booking).toLowerCase()}`);

      expect(response.body.ticket.status).toBe('cancelled');
    });

    it.each([
      ['a forged signature', (code: string) => code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A')],
      ["another booking's id", (code: string) => code.replace(/^\d+/, '9999')],
      ['garbage', () => 'not-a-ticket'],
    ])('rejects %s', async (_case, tamper) => {
      const { body } = await book();

      const response = await request(ctx.app).get(`/api/tickets/${tamper(codes.codeFor(body.booking))}`);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('TICKET_NOT_FOUND');
    });
  });
});
