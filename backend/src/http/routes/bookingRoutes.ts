import { Router, type RequestHandler } from 'express';
import { fromCents } from '../../domain/money';
import type { BookingService } from '../../services/bookingService';
import { presentBooking } from '../presenters';
import { currentUser } from '../requestContext';
import { parseId } from '../validation/validate';

/** /api/bookings - the logged-in user's own bookings. */
export function createBookingRouter(bookingService: BookingService, authenticate: RequestHandler): Router {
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

  return router;
}
