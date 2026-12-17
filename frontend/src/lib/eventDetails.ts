import type { EventItem } from '../api/types';
import { formatDateTime, formatTime } from './format';

type Place = Pick<EventItem, 'venue' | 'city'>;

/** "MMRDA Grounds, Mumbai", without repeating a city the venue already names. */
export function venueWithCity({ venue, city }: Place): string {
  if (!city || venue.toLowerCase().includes(city.toLowerCase())) return venue;
  return `${venue}, ${city}`;
}

/** A Google Maps search for the venue: works without an API key and opens the app on phones. */
export function mapsUrl(place: Place): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueWithCity(place))}`;
}

/** "Sat, 1 Feb 2030, 7:30 pm - 10:30 pm", or both full dates when the event runs past one day. */
export function formatSchedule({ startsAt, endsAt }: Pick<EventItem, 'startsAt' | 'endsAt'>): string {
  const start = formatDateTime(startsAt);
  if (!endsAt) return start;
  const sameDay = new Date(startsAt).toDateString() === new Date(endsAt).toDateString();
  return `${start} - ${sameDay ? formatTime(endsAt) : formatDateTime(endsAt)}`;
}
