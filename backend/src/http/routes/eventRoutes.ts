import { Router, type RequestHandler } from 'express';
import type { BookingService } from '../../services/bookingService';
import type { EventService } from '../../services/eventService';
import { requireAdmin } from '../middleware/requireAdmin';
import { presentBooking, presentEvent } from '../presenters';
import { currentUser } from '../requestContext';
import { bookTicketsSchema } from '../validation/bookingSchemas';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from '../validation/eventSchemas';
import { parseId, parseOrThrow } from '../validation/validate';

/** /api/events - every route requires a logged-in user; writes require an admin. */
export function createEventRouter(
  eventService: EventService,
  bookingService: BookingService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', (_req, res) => {
    res.json({ events: eventService.listUpcoming().map(presentEvent) });
  });

  // Registered before the /:id routes so "search" and "cities" are never mistaken for an id.
  router.get('/search', (req, res) => {
    const filters = parseOrThrow(searchEventsSchema, req.query);
    res.json({ events: eventService.search(filters).map(presentEvent) });
  });

  router.get('/cities', (_req, res) => {
    res.json({ cities: eventService.upcomingCities() });
  });

  router.get('/:id', (req, res) => {
    res.json({ event: presentEvent(eventService.get(parseId(req.params.id, 'Event id'))) });
  });

  router.post('/', requireAdmin, (req, res) => {
    const input = parseOrThrow(createEventSchema, req.body ?? {});
    res.status(201).json({ event: presentEvent(eventService.create(input)) });
  });

  router.put('/:id', requireAdmin, (req, res) => {
    const id = parseId(req.params.id, 'Event id');
    const changes = parseOrThrow(updateEventSchema, req.body ?? {});
    res.json({ event: presentEvent(eventService.update(id, changes)) });
  });

  router.delete('/:id', requireAdmin, (req, res) => {
    eventService.delete(parseId(req.params.id, 'Event id'));
    res.status(204).end();
  });

  router.post('/:id/book', (req, res) => {
    const eventId = parseId(req.params.id, 'Event id');
    const { tickets, ticketTypeId } = parseOrThrow(bookTicketsSchema, req.body ?? {});
    const booking = bookingService.book(currentUser(req).id, eventId, tickets, ticketTypeId);
    res.status(201).json({ booking: presentBooking(booking) });
  });

  router.post('/:id/add-seats', requireAdmin, (req, res) => {
    const eventId = parseId(req.params.id, 'Event id');
    const { seats, ticketTypeId } = parseOrThrow(addSeatsSchema, req.body ?? {});
    res.json({ event: presentEvent(eventService.addSeats(eventId, seats, ticketTypeId)) });
  });

  return router;
}
