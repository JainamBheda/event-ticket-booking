import { Router, type RequestHandler } from 'express';
import type { BookingService } from '../../services/bookingService';
import { presentBooking } from '../presenters';
import { currentUser } from '../requestContext';
import { parseId } from '../validation/validate';

/**
 * /api/holds - the logged-in user's seat holds (created with POST /api/events/:id/hold).
 * Confirming pays and turns the hold into a booking; deleting gives the seats back.
 */
export function createHoldRouter(bookingService: BookingService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.post('/:id/confirm', (req, res) => {
    const holdId = parseId(req.params.id, 'Hold id');
    const booking = bookingService.confirmHold(currentUser(req).id, holdId);
    res.status(201).json({ booking: presentBooking(booking) });
  });

  router.delete('/:id', (req, res) => {
    bookingService.releaseHold(currentUser(req).id, parseId(req.params.id, 'Hold id'));
    res.status(204).end();
  });

  return router;
}
