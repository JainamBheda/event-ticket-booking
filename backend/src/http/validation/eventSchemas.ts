import { z } from 'zod';
import { EVENT_CATEGORIES, MAX_TICKET_TYPES } from '../../domain/event';
import { hasAtMostTwoDecimals, toCents } from '../../domain/money';

const MAX_PRICE = 1_000_000;
const MAX_SEATS = 1_000_000;

/** ISO 8601 date-time that states its timezone (Z or ±hh:mm), so it is never ambiguous. */
export const ISO_DATE_TIME_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

const code = z
  .string({ error: 'Event code is required' })
  .trim()
  .toUpperCase()
  .min(2, 'Event code must be at least 2 characters')
  .max(30, 'Event code must be at most 30 characters')
  .regex(/^[A-Z0-9-]+$/, 'Event code may only contain letters, numbers and hyphens');

const name = z
  .string({ error: 'Name is required' })
  .trim()
  .min(1, 'Name is required')
  .max(150, 'Name must be at most 150 characters');

const venue = z
  .string({ error: 'Venue is required' })
  .trim()
  .min(1, 'Venue is required')
  .max(150, 'Venue must be at most 150 characters');

const category = z.enum(EVENT_CATEGORIES, {
  error: `Category must be one of: ${EVENT_CATEGORIES.join(', ')}`,
});

const startsAt = z
  .string({ error: 'Start time is required' })
  .regex(
    ISO_DATE_TIME_WITH_ZONE,
    'Start time must be an ISO 8601 date-time with a timezone, e.g. 2030-02-01T18:30:00Z',
  )
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Start time is not a valid date')
  .transform((value) => new Date(value).toISOString());

const price = z
  .number({ error: 'Price must be a number' })
  .min(0, 'Price cannot be negative')
  .max(MAX_PRICE, `Price must be at most ${MAX_PRICE}`)
  .refine(hasAtMostTwoDecimals, 'Price can have at most two decimal places');

const seatsAvailable = z
  .int({ error: 'Seats available must be a whole number' })
  .min(0, 'Seats available cannot be negative')
  .max(MAX_SEATS, `Seats available must be at most ${MAX_SEATS}`);

/** Optional text: blank means "none" (null), so a detail can be cleared again. */
const optionalDetail = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .nullable()
    .optional()
    .transform((value) => (value === '' ? null : value));

const description = optionalDetail('Description', 2000);

const city = optionalDetail('City', 80);

const imageUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z
    .url({ protocol: /^https?$/, error: 'Image URL must be a web address starting with http:// or https://' })
    .max(500, 'Image URL must be at most 500 characters')
    .nullable()
    .optional(),
);

const endsAt = z
  .string({ error: 'End time must be text' })
  .regex(ISO_DATE_TIME_WITH_ZONE, 'End time must be an ISO 8601 date-time with a timezone')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'End time is not a valid date')
  .transform((value) => new Date(value).toISOString())
  .nullable()
  .optional();

const ticketTypeName = z
  .string({ error: 'Ticket type name is required' })
  .trim()
  .min(1, 'Ticket type name is required')
  .max(40, 'Ticket type name must be at most 40 characters');

/** Names must differ (ignoring case), so customers can tell the types apart. */
function namesAreUnique(types: readonly { name: string }[]): boolean {
  return new Set(types.map((type) => type.name.toLowerCase())).size === types.length;
}

const ticketTypeList = <T extends z.ZodType<{ name: string }>>(item: T) =>
  z
    .array(item, { error: 'Ticket types must be a list' })
    .min(1, 'Add at least one ticket type')
    .max(MAX_TICKET_TYPES, `An event can have at most ${MAX_TICKET_TYPES} ticket types`)
    .refine(namesAreUnique, 'Each ticket type needs a different name');

/** A ticket type of a new event, e.g. { "name": "Gold", "price": 999, "seatsAvailable": 50 }. */
const newTicketType = z
  .object({ name: ticketTypeName, price, seatsAvailable })
  .transform(({ price: amount, ...rest }) => ({ ...rest, priceCents: toCents(amount) }));

/**
 * POST /api/events. Give either `price` and `seatsAvailable` (one "General" ticket type) or `ticketTypes`.
 * Output carries the ticket types with `priceCents`; missing details become null.
 */
export const createEventSchema = z
  .object({
    code,
    name,
    venue,
    category,
    startsAt,
    price: price.optional(),
    seatsAvailable: seatsAvailable.optional(),
    ticketTypes: ticketTypeList(newTicketType).optional(),
    description,
    imageUrl,
    city,
    endsAt,
  })
  .superRefine((input, ctx) => {
    if (input.ticketTypes) {
      if (input.price !== undefined || input.seatsAvailable !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['ticketTypes'],
          message: 'Give either price and seatsAvailable, or ticketTypes, not both',
        });
      }
      return;
    }
    if (input.price === undefined) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Price is required' });
    if (input.seatsAvailable === undefined) {
      ctx.addIssue({ code: 'custom', path: ['seatsAvailable'], message: 'Seats available is required' });
    }
  })
  .transform(
    ({ price: amount, seatsAvailable: seats, ticketTypes, description: text, imageUrl: image, city: place, endsAt: end, ...rest }) => ({
      ...rest,
      ticketTypes: ticketTypes ?? [{ name: 'General', priceCents: toCents(amount ?? 0), seatsAvailable: seats ?? 0 }],
      description: text ?? null,
      imageUrl: image ?? null,
      city: place ?? null,
      endsAt: end ?? null,
    }),
  );

export type CreateEventInput = z.output<typeof createEventSchema>;

/**
 * A ticket type in an update: with `id`, renames or re-prices that type (its seats change through add-seats);
 * without `id`, adds a new type, which needs its seats.
 */
const ticketTypeChange = z
  .object({
    id: z.int({ error: 'Ticket type id must be a whole number' }).positive().optional(),
    name: ticketTypeName,
    price,
    seatsAvailable: seatsAvailable.optional(),
  })
  .superRefine((type, ctx) => {
    if (type.id !== undefined && type.seatsAvailable !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['seatsAvailable'],
        message: 'Seats of an existing ticket type change through add-seats',
      });
    }
    if (type.id === undefined && type.seatsAvailable === undefined) {
      ctx.addIssue({ code: 'custom', path: ['seatsAvailable'], message: 'A new ticket type needs its number of seats' });
    }
  })
  .transform(({ price: amount, ...rest }) => ({ ...rest, priceCents: toCents(amount) }));

export type TicketTypeChange = z.output<typeof ticketTypeChange>;

/**
 * PUT /api/events/:id - any subset of the details. `price` re-prices an event with one ticket type;
 * `ticketTypes` renames, re-prices or adds types. Seats are deliberately not editable here: they only
 * change through add-seats, bookings and cancellations, so the count stays traceable.
 */
export const updateEventSchema = z
  .strictObject(
    {
      code,
      name,
      venue,
      category,
      startsAt,
      price,
      ticketTypes: ticketTypeList(ticketTypeChange),
      description,
      imageUrl,
      city,
      endsAt,
    },
    {
      error: (issue) =>
        issue.code === 'unrecognized_keys'
          ? `Unknown or read-only field(s): ${issue.keys.join(', ')}. Use POST /api/events/:id/add-seats to change seats.`
          : undefined,
    },
  )
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Provide at least one field to update')
  .transform(({ price: amount, ...rest }) => ({
    ...rest,
    priceCents: amount === undefined ? undefined : toCents(amount),
  }));

export type UpdateEventInput = z.output<typeof updateEventSchema>;

/** POST /api/events/:id/add-seats - e.g. { "seats": 50, "ticketTypeId": 3 } (the type is optional with one type). */
export const addSeatsSchema = z.object({
  seats: z
    .int({ error: 'Seats must be a whole number' })
    .min(1, 'Add at least 1 seat')
    .max(MAX_SEATS, `You can add at most ${MAX_SEATS} seats at a time`),
  ticketTypeId: z.int({ error: 'Ticket type id must be a whole number' }).positive().optional(),
});

// ---------------------------------------------------------------------------
// Search (query string)
// ---------------------------------------------------------------------------

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Query strings send "" for untouched form fields; treat that as "no filter". */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalText = (label: string) =>
  z.preprocess(
    blankToUndefined,
    z
      .string({ error: `${label} must be text` })
      .trim()
      .max(150, `${label} must be at most 150 characters`)
      .optional(),
  );

/**
 * A date ("2030-02-01") or ISO date-time. A bare date means the start of that day (UTC)
 * for `from` and the end of that day for `to`, so the range includes the whole end date.
 */
const dateBound = (label: string, edge: 'start' | 'end') =>
  z.preprocess(
    blankToUndefined,
    z
      .string({ error: `${label} must be a date` })
      .refine(
        (value) =>
          (DATE_ONLY.test(value) || ISO_DATE_TIME_WITH_ZONE.test(value)) &&
          !Number.isNaN(Date.parse(value)),
        `${label} must be a date (YYYY-MM-DD) or an ISO 8601 date-time`,
      )
      .transform((value) => {
        if (!DATE_ONLY.test(value)) return new Date(value).toISOString();
        return `${value}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`;
      })
      .optional(),
  );

const priceBound = (label: string) =>
  z.preprocess(
    blankToUndefined,
    z.coerce
      .number({ error: `${label} must be a number` })
      .min(0, `${label} cannot be negative`)
      .optional(),
  );

/** GET /api/events/search?name=&venue=&city=&category=&from=&to=&minPrice=&maxPrice= */
export const searchEventsSchema = z
  .object({
    name: optionalText('Name'),
    venue: optionalText('Venue'),
    city: optionalText('City'),
    category: z.preprocess(blankToUndefined, category.optional()),
    from: dateBound('From date', 'start'),
    to: dateBound('To date', 'end'),
    minPrice: priceBound('Minimum price'),
    maxPrice: priceBound('Maximum price'),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    error: 'From date must be on or before the to date',
    path: ['from'],
  })
  .refine(
    (query) =>
      query.minPrice === undefined || query.maxPrice === undefined || query.minPrice <= query.maxPrice,
    { error: 'Minimum price must not be greater than maximum price', path: ['minPrice'] },
  )
  .transform(({ minPrice, maxPrice, ...rest }) => ({
    ...rest,
    minPriceCents: minPrice === undefined ? undefined : toCents(minPrice),
    maxPriceCents: maxPrice === undefined ? undefined : toCents(maxPrice),
  }));

export type EventSearchFilters = z.output<typeof searchEventsSchema>;
