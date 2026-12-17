import { Router, type RequestHandler } from 'express';
import { fromCents } from '../../domain/money';
import type { BookingService } from '../../services/bookingService';
import type { TicketService } from '../../services/ticketService';
import { presentBooking } from '../presenters';
import { currentUser } from '../requestContext';
import { parseId } from '../validation/validate';

/** /api/bookings - the logged-in user's own bookings. */
export function createBookingRouter(
  bookingService: BookingService,
  ticketService: TicketService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/me', (req, res) => {
    const bookings = bookingService.listForUser(currentUser(req).id);
    res.json({ bookings: bookings.map(presentBooking) });
  });

  router.post('/:id/cancel', (req, res) => {
    const bookingId = parseId(req.params.id, 'Booking id');
    const { booking, refundedCents, refundPercent } = bookingService.cancel(currentUser(req).id, bookingId);
    res.json({ booking: presentBooking(booking), refund: fromCents(refundedCents), refundPercent });
  });

  router.get('/:id/ticket.pdf', async (req, res) => {
    const bookingId = parseId(req.params.id, 'Booking id');
    const { filename, content } = await ticketService.pdf(currentUser(req).id, bookingId);
    res.type('application/pdf').attachment(filename).send(content);
  });

  router.post('/:id/send-ticket', async (req, res) => {
    const bookingId = parseId(req.params.id, 'Booking id');
    const { sentTo } = await ticketService.email(currentUser(req).id, bookingId);
    res.json({ sentTo, delivered: ticketService.emailsDelivered });
  });

  return router;
}
