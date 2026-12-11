import type { Event } from '../domain/event';
import { fromCents } from '../domain/money';

/** Shapes an event for the API: money goes out as a decimal amount. */
export function presentEvent(event: Event) {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt,
    price: fromCents(event.priceCents),
    seatsAvailable: event.seatsAvailable,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}
