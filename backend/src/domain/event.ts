/** Categories an event can belong to. Single source of truth for validation and the DB schema. */
export const EVENT_CATEGORIES = [
  'concert',
  'conference',
  'sports',
  'theatre',
  'comedy',
  'workshop',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** True once the event's start time has been reached; started events can't be booked or cancelled. */
export function hasStarted(event: { startsAt: string }, now: Date): boolean {
  return new Date(event.startsAt) <= now;
}

/** An event as the rest of the application sees it (money is kept in cents). */
export interface Event {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  /** ISO 8601 date-time in UTC. */
  startsAt: string;
  /** The cheapest ticket type's price. */
  priceCents: number;
  /** Seats left across all ticket types. */
  seatsAvailable: number;
  /** At least one; cheapest first. */
  ticketTypes: TicketType[];
  /** Optional details shown on the event page. */
  description: string | null;
  imageUrl: string | null;
  city: string | null;
  /** ISO 8601 date-time in UTC, after `startsAt`. */
  endsAt: string | null;
  /** Where an imported event was listed (null for events created here). */
  source: EventSource | null;
  createdAt: string;
  updatedAt: string;
}

/** Most ticket types one event can have. */
export const MAX_TICKET_TYPES = 6;

/** A kind of ticket for an event (e.g. "Gold"), with its own price and seats. */
export interface TicketType {
  id: number;
  eventId: number;
  name: string;
  priceCents: number;
  seatsAvailable: number;
}

/** The public listing an imported event came from, credited and linked on the event page. */
export interface EventSource {
  name: string;
  url: string;
}
