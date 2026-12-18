import type { BookingWithEvent } from '../domain/booking';
import { ConflictError, ForbiddenError, NotFoundError, UpstreamError } from '../errors';
import type { BookingRepository } from '../repositories/bookingRepository';
import type { EventRepository } from '../repositories/eventRepository';
import type { UserRepository } from '../repositories/userRepository';
import type { Mailer, MailMessage } from '../tickets/mailer';
import type { TicketCodes } from '../tickets/ticketCodes';
import { renderTicketPdf, type TicketDetails } from '../tickets/ticketDocument';
import { ticketEmail } from '../tickets/ticketEmail';

/** What the public ticket check reveals: enough to admit someone, nothing private (no email, no surname). */
export interface TicketCheck {
  code: string;
  bookingId: number;
  status: BookingWithEvent['status'];
  /** "Asha P." */
  holder: string;
  tickets: number;
  ticketTypeName: string | null;
  event: { name: string; venue: string; city: string | null; startsAt: string; endsAt: string | null };
}

/**
 * E-tickets: a PDF per confirmed booking with a QR code that opens the public ticket check, emailed to the
 * customer after booking. Codes are signed (see TicketCodes), so the check needs no stored secret per ticket.
 */
export class TicketService {
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly bookings: BookingRepository,
    private readonly events: EventRepository,
    private readonly users: UserRepository,
    private readonly codes: TicketCodes,
    private readonly mailer: Mailer,
    private readonly publicAppUrl: string,
    /** Email each new booking's ticket automatically (on in the app; tests that don't need it turn it off). */
    private readonly emailAfterBooking: boolean,
    private readonly logError: (message: string, error: unknown) => void = (message, error) =>
      console.error(message, error),
  ) {}

  /** True when ticket emails really go out (SMTP), false when they are only kept in the local outbox. */
  get emailsDelivered(): boolean {
    return this.mailer.delivers;
  }

  /** The ticket PDF for one of the user's confirmed bookings. */
  async pdf(userId: number, bookingId: number): Promise<{ filename: string; content: Buffer }> {
    const details = this.details(this.ownConfirmedBooking(userId, bookingId));
    return { filename: `ticket-${bookingId}.pdf`, content: await renderTicketPdf(details) };
  }

  /**
   * Emails the ticket to the booking's owner and says where it went. If the mail server fails, the reason is
   * logged for whoever runs the app, and the customer gets a clear 502 instead of a generic error.
   */
  async email(userId: number, bookingId: number): Promise<{ sentTo: string }> {
    const message = await this.ticketMessage(this.ownConfirmedBooking(userId, bookingId));
    try {
      await this.mailer.send(message);
    } catch (error) {
      this.logError(`Could not email the ticket for booking #${bookingId}:`, error);
      throw new UpstreamError(
        'The email service is not working right now. Download the e-ticket instead, or try again later.',
        'EMAIL_FAILED',
      );
    }
    return { sentTo: message.to };
  }

  /**
   * After a booking: emails its ticket without holding up the response (failures are logged, not thrown).
   * Returns the address it is going to, or null when nothing will actually be delivered.
   */
  afterBooking(booking: { id: number; userId: number }): string | null {
    if (!this.emailAfterBooking) return null;
    this.sendInBackground(booking.id);
    return this.mailer.delivers ? (this.users.findById(booking.userId)?.email ?? null) : null;
  }

  private sendInBackground(bookingId: number): void {
    const job = (async () => {
      const booking = this.bookings.findById(bookingId);
      if (booking?.status === 'confirmed') await this.mailer.send(await this.ticketMessage(booking));
    })()
      .catch((error: unknown) => this.logError(`Could not email the ticket for booking #${bookingId}:`, error))
      .finally(() => this.pending.delete(job));
    this.pending.add(job);
  }

  /** Resolves once ticket emails sent in the background have finished (graceful shutdown, tests). */
  async settled(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }

  /** The public check behind the QR code. Unknown or forged codes are 404. */
  check(code: string): TicketCheck {
    const bookingId = this.codes.bookingIdIn(code);
    const booking = bookingId === null ? undefined : this.bookings.findById(bookingId);
    if (!booking || !this.codes.isGenuine(code, booking)) {
      throw new NotFoundError('This is not a valid ticket', 'TICKET_NOT_FOUND');
    }
    const details = this.details(booking);
    return {
      code: details.code,
      bookingId: booking.id,
      status: booking.status,
      holder: shortName(details.holderName),
      tickets: booking.tickets,
      ticketTypeName: details.ticketTypeName,
      event: {
        name: details.eventName,
        venue: details.venue,
        city: details.city,
        startsAt: details.startsAt,
        endsAt: details.endsAt,
      },
    };
  }

  private async ticketMessage(booking: BookingWithEvent): Promise<MailMessage> {
    const details = this.details(booking);
    const owner = this.users.findById(booking.userId);
    if (!owner) throw new NotFoundError('The ticket holder no longer exists', 'USER_NOT_FOUND');
    return ticketEmail(owner.email, details, await renderTicketPdf(details));
  }

  private ownConfirmedBooking(userId: number, bookingId: number): BookingWithEvent {
    const booking = this.bookings.findById(bookingId);
    if (!booking) throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    if (booking.userId !== userId) {
      throw new ForbiddenError('You can only get tickets for your own bookings', 'NOT_BOOKING_OWNER');
    }
    if (booking.status !== 'confirmed') {
      throw new ConflictError('This booking was cancelled, so it has no ticket', 'BOOKING_CANCELLED');
    }
    return booking;
  }

  private details(booking: BookingWithEvent): TicketDetails {
    // Bookings are deleted with their event, so the event is always there.
    const event = this.events.findById(booking.eventId);
    const code = this.codes.codeFor(booking);
    return {
      code,
      verifyUrl: `${this.publicAppUrl}/tickets/${code}`,
      bookingId: booking.id,
      holderName: this.users.findById(booking.userId)?.name ?? 'Ticket holder',
      eventName: booking.event.name,
      venue: booking.event.venue,
      city: event?.city ?? null,
      startsAt: booking.event.startsAt,
      endsAt: event?.endsAt ?? null,
      ticketTypeName: event && event.ticketTypes.length > 1 ? booking.ticketTypeName : null,
      tickets: booking.tickets,
      totalPriceCents: booking.totalPriceCents,
      bookedAt: booking.bookedAt,
      sourceName: event?.source?.name ?? null,
    };
  }
}

/** "Asha Patel" -> "Asha P." */
function shortName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}
