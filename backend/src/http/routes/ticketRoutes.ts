import { Router } from 'express';
import type { TicketService } from '../../services/ticketService';

/**
 * /api/tickets - public, no login: the check a ticket's QR code opens (as staff at the door would scan it).
 * Only a genuine, signed code finds a ticket, and it reveals no private details.
 */
export function createTicketRouter(ticketService: TicketService): Router {
  const router = Router();

  router.get('/:code', (req, res) => {
    res.json({ ticket: ticketService.check(req.params.code) });
  });

  return router;
}
