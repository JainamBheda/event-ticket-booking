import type { EventItem } from '../api/types';

/** Up to this many seats counts as "few left". */
const FEW_SEATS_THRESHOLD = 10;

export type AvailabilityStatus = 'available' | 'few-left' | 'sold-out' | 'started';

export interface Availability {
  bookable: boolean;
  status: AvailabilityStatus;
  label: string;
}

/**
 * Whether an event can be booked right now, and how to describe it.
 * Mirrors the server rules (no booking once started or sold out); the server stays the authority.
 */
export function getAvailability(
  event: Pick<EventItem, 'startsAt' | 'seatsAvailable'>,
  now: Date = new Date(),
): Availability {
  if (new Date(event.startsAt) <= now) {
    return { bookable: false, status: 'started', label: 'Event started' };
  }
  if (event.seatsAvailable === 0) {
    return { bookable: false, status: 'sold-out', label: 'Sold out' };
  }
  if (event.seatsAvailable <= FEW_SEATS_THRESHOLD) {
    return { bookable: true, status: 'few-left', label: `Only ${event.seatsAvailable} left` };
  }
  return { bookable: true, status: 'available', label: `${event.seatsAvailable} seats left` };
}
