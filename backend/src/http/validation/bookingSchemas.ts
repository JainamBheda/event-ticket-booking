import { z } from 'zod';

/** POST /api/events/:id/book - e.g. { "tickets": 2 } */
export const bookTicketsSchema = z.object({
  tickets: z
    .int({ error: 'Tickets must be a whole number' })
    .min(1, 'You must book at least 1 ticket'),
});

export type BookTicketsInput = z.output<typeof bookTicketsSchema>;
