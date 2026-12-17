import { Link } from 'react-router';
import type { EventItem } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { venueWithCity } from '../lib/eventDetails';
import { getAvailability, type AvailabilityStatus } from '../lib/eventAvailability';
import { formatDate, formatPrice, formatTime } from '../lib/format';
import { EventPoster } from './EventPoster';
import { CalendarIcon, ClockIcon, MapPinIcon, SeatIcon } from './icons';

const AVAILABILITY_STYLES: Record<AvailabilityStatus, string> = {
  available: 'bg-ink-50 text-ink-700',
  'few-left': 'bg-lime-400 text-ink-950',
  'sold-out': 'bg-paper-200 text-ink-500',
  started: 'bg-paper-200 text-ink-600',
};

interface EventCardProps {
  event: EventItem;
  onBook: (event: EventItem) => void;
  /** Injectable for tests; defaults to the current time. */
  now?: Date;
}

/** One event in the grid, linking to its page. The Book button is disabled when the event is sold out or has started. */
export function EventCard({ event, onBook, now }: EventCardProps) {
  const style = CATEGORY_STYLES[event.category];
  const availability = getAvailability(event, now);
  const start = new Date(event.startsAt);

  return (
    <article className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative h-40 overflow-hidden text-paper-50">
        <EventPoster event={event} className="absolute inset-0 size-full transition duration-500 group-hover:scale-105" />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-ink-950/60 px-2.5 py-1 text-xs font-semibold backdrop-blur">
          <span aria-hidden="true">{style.emoji}</span> {style.label}
        </span>
        <div className="absolute top-3 right-3 rounded-xl bg-paper-50 px-2.5 py-1 text-center text-ink-900 shadow">
          <p className="text-[10px] font-bold tracking-wide text-ink-500 uppercase">
            {start.toLocaleDateString('en-IN', { month: 'short' })}
          </p>
          <p className="text-lg leading-none font-extrabold">{start.getDate()}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="line-clamp-2 text-lg leading-snug font-bold text-ink-900">
            <Link to={`/events/${event.id}`} className="hover:underline focus-visible:underline">
              {event.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-xs font-medium tracking-wide text-ink-400">{event.code}</p>
        </div>

        <ul className="space-y-1.5 text-sm text-ink-600">
          <li className="flex items-center gap-2">
            <MapPinIcon className="shrink-0 text-ink-400" />
            <span className="truncate">{venueWithCity(event)}</span>
          </li>
          <li className="flex items-center gap-2">
            <CalendarIcon className="shrink-0 text-ink-400" />
            {formatDate(event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <ClockIcon className="shrink-0 text-ink-400" />
            {formatTime(event.startsAt)}
          </li>
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <div>
            <p className="text-xs text-ink-500">From</p>
            <p className="font-display text-2xl font-bold text-ink-950">{formatPrice(event.price)}</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              AVAILABILITY_STYLES[availability.status]
            }`}
          >
            <SeatIcon />
            {availability.label}
          </span>
        </div>

        <div className="flex gap-2">
          <Link to={`/events/${event.id}`} className="btn-secondary flex-1" aria-label={`Details for ${event.name}`}>
            Details
          </Link>
          <button
            type="button"
            className="btn-primary flex-[2]"
            disabled={!availability.bookable}
            onClick={() => onBook(event)}
            title={availability.bookable ? undefined : availability.label}
          >
            Book now
          </button>
        </div>
      </div>
    </article>
  );
}
