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
  createdAt: string;
  updatedAt: string;
}
