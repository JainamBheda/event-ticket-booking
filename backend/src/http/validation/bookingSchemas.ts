import { z } from 'zod';
import { MAX_TICKETS_PER_BOOKING } from '../../domain/booking';

/** POST /api/events/:id/book - e.g. { "tickets": 2, "ticketTypeId": 5 } (the type is optional with one type). */
export const bookTicketsSchema = z.object({
  tickets: z
    .int({ error: 'Tickets must be a whole number' })
    .min(1, 'You must book at least 1 ticket')
    .max(MAX_TICKETS_PER_BOOKING, `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets at a time`),
  ticketTypeId: z.int({ error: 'Ticket type id must be a whole number' }).positive().optional(),
});

export type BookTicketsInput = z.output<typeof bookTicketsSchema>;
