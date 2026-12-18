import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMailer, OutboxMailer, SmtpMailer } from '../../src/tickets/mailer';
import { TicketCodes } from '../../src/tickets/ticketCodes';
import {
  formatInr,
  formatIst,
  printable,
  renderTicketPdf,
  ticketSummary,
  type TicketDetails,
} from '../../src/tickets/ticketDocument';
import { ticketEmail } from '../../src/tickets/ticketEmail';

const ticket: TicketDetails = {
  code: '42-ABCDEF0123456789ABCD',
  verifyUrl: 'https://tickets.test/tickets/42-ABCDEF0123456789ABCD',
  bookingId: 42,
  holderName: 'Asha Patel',
  eventName: 'Sunset Sound Festival',
  venue: 'Juhu Beach Grounds',
  city: 'Mumbai',
  startsAt: '2030-02-01T13:00:00.000Z',
  endsAt: '2030-02-01T19:00:00.000Z',
  ticketTypeName: 'Gold',
  tickets: 2,
  totalPriceCents: 240_000,
  bookedAt: '2030-01-01T12:00:00.000Z',
  sourceName: 'District',
};

describe('TicketCodes', () => {
  const codes = new TicketCodes('secret-one');
  const booking = { id: 42, bookedAt: '2030-01-01T12:00:00.000Z' };

  it('signs bookings into codes that check out', () => {
    const code = codes.codeFor(booking);

    expect(code).toMatch(/^42-[0-9A-F]{20}$/);
    expect(codes.bookingIdIn(code)).toBe(42);
    expect(codes.isGenuine(code, booking)).toBe(true);
    expect(codes.isGenuine(` ${code.toLowerCase()} `, booking)).toBe(true);
  });

  it('rejects codes signed with another secret, for another booking, or tampered', () => {
    const code = codes.codeFor(booking);

    expect(new TicketCodes('secret-two').isGenuine(code, booking)).toBe(false);
    expect(codes.isGenuine(code, { id: 43, bookedAt: booking.bookedAt })).toBe(false);
    expect(codes.isGenuine(code.replace(/^42/, '43'), { id: 43, bookedAt: booking.bookedAt })).toBe(false);
    // Same id after a database reset, booked at another time.
    expect(codes.isGenuine(code, { id: 42, bookedAt: '2030-03-01T09:00:00.000Z' })).toBe(false);
  });

  it('only reads ids from well-formed codes', () => {
    const code = codes.codeFor(booking);

    expect(codes.bookingIdIn(code.replace(/^42/, '042'))).toBeNull();
    expect(codes.bookingIdIn(code.slice(0, -2))).toBeNull();
    expect(codes.bookingIdIn('')).toBeNull();
  });
});

describe('ticket text', () => {
  it('shows times in India time and money in rupees', () => {
    expect(formatIst('2030-02-01T13:00:00.000Z')).toBe('Friday, 1 February 2030, 6:30 pm IST');
    expect(formatInr(240_000)).toBe('INR 2,400.00');
    expect(formatInr(123_456_789)).toBe('INR 12,34,567.89');
  });

  it('summarises the tickets', () => {
    expect(ticketSummary(2, 'Gold')).toBe('2 x Gold tickets');
    expect(ticketSummary(1, null)).toBe('1 x ticket');
  });

  it('keeps only characters the PDF fonts can print', () => {
    expect(printable('Café “Live” – Mumbai')).toBe('Café “Live” – Mumbai');
    expect(printable('सरताज Sartaaj  Live 🎤')).toBe('Sartaaj Live');
  });
});

describe('renderTicketPdf', () => {
  it('renders a one-page PDF', async () => {
    const pdf = await renderTicketPdf(ticket);

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    // Everything, footer included, fits on one page.
    expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
    expect(pdf.toString('latin1')).toContain('/Subtype /Image');
  });
});

describe('ticketEmail', () => {
  it('escapes event details in the HTML and keeps the subject on one line', () => {
    const mail = ticketEmail('asha@example.com', { ...ticket, eventName: 'Rock <b>Night</b>\r\nBcc: x@evil.test' }, Buffer.from('%PDF-'));

    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.html).not.toContain('<b>Night</b>');
    expect(mail.html).toContain('Rock &#60;b&#62;Night&#60;/b&#62;');
    expect(mail.text).toContain('Tickets: 2 x Gold tickets');
    expect(mail.text).toContain('Where:   Juhu Beach Grounds, Mumbai');
  });
});

describe('createMailer', () => {
  it('sends through SMTP when a host is configured, and keeps mail locally otherwise', () => {
    const smtp = createMailer({
      from: 'a@example.com',
      smtp: { host: 'smtp.example.com', port: 587, secure: false, user: 'u', pass: 'p' },
      outboxDir: './outbox',
    });
    const local = createMailer({ from: 'a@example.com', smtp: null, outboxDir: './outbox' });

    expect(smtp).toBeInstanceOf(SmtpMailer);
    expect(smtp.delivers).toBe(true);
    expect(local).toBeInstanceOf(OutboxMailer);
    expect(local.delivers).toBe(false);
  });
});

describe('SmtpMailer', () => {
  it("gives up instead of hanging when the mail server never answers (e.g. a blocked port)", async () => {
    const sockets: Socket[] = [];
    const silent = createServer((socket) => sockets.push(socket)); // accepts connections, never says hello
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
    const { port } = silent.address() as AddressInfo;
    const mailer = new SmtpMailer(
      'a@example.com',
      { host: '127.0.0.1', port, secure: false, user: 'u', pass: 'p' },
      { connect: 300, greeting: 300, idle: 300 },
    );

    try {
      await expect(mailer.send(ticketEmail('asha@example.com', ticket, Buffer.from('%PDF')))).rejects.toThrow(/greeting|timeout/i);
    } finally {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => silent.close(resolve));
    }
  });
});

describe('OutboxMailer', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('saves each email, attachment included, as an .eml file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'outbox-'));
    dirs.push(dir);
    const logged: string[] = [];
    const mailer = new OutboxMailer('TicketNest <tickets@ticketnest.example>', join(dir, 'outbox'), (line) => logged.push(line));

    await mailer.send(ticketEmail('asha@example.com', ticket, Buffer.from('%PDF-1.3 test')));

    const [file] = readdirSync(join(dir, 'outbox'));
    expect(file).toMatch(/asha_example_com\.eml$/);
    const eml = readFileSync(join(dir, 'outbox', file), 'utf8');
    expect(eml).toContain('To: asha@example.com');
    expect(eml).toContain('filename=ticket-42.pdf');
    expect(mailer.delivers).toBe(false);
    expect(logged[0]).toContain('set SMTP_HOST to send real email');
  });
});
