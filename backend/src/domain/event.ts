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
  priceCents: number;
  seatsAvailable: number;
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

/** The public listing an imported event came from, credited and linked on the event page. */
export interface EventSource {
  name: string;
  url: string;
}
