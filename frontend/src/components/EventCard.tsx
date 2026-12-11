import type { EventItem } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { getAvailability, type AvailabilityStatus } from '../lib/eventAvailability';
import { formatDate, formatPrice, formatTime } from '../lib/format';
import { CalendarIcon, ClockIcon, MapPinIcon, SeatIcon } from './icons';

const AVAILABILITY_STYLES: Record<AvailabilityStatus, string> = {
  available: 'bg-emerald-50 text-emerald-700',
  'few-left': 'bg-amber-50 text-amber-700',
  'sold-out': 'bg-rose-50 text-rose-700',
  started: 'bg-slate-100 text-slate-600',
};

interface EventCardProps {
  event: EventItem;
  onBook: (event: EventItem) => void;
  /** Injectable for tests; defaults to the current time. */
  now?: Date;
}

/** One event in the grid. The Book button is disabled when the event is sold out or has started. */
export function EventCard({ event, onBook, now }: EventCardProps) {
  const style = CATEGORY_STYLES[event.category];
  const availability = getAvailability(event, now);
  const start = new Date(event.startsAt);

  return (
    <article className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className={`relative h-28 bg-linear-to-br ${style.banner} p-4 text-white`}>
        <span className="absolute -right-2 -bottom-6 text-8xl opacity-25 transition group-hover:scale-110" aria-hidden="true">
          {style.emoji}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold backdrop-blur">
          <span aria-hidden="true">{style.emoji}</span> {style.label}
        </span>
        <div className="absolute top-3 right-3 rounded-xl bg-white/95 px-2.5 py-1 text-center text-slate-900 shadow">
          <p className="text-[10px] font-bold tracking-wide text-rose-600 uppercase">
            {start.toLocaleDateString('en-IN', { month: 'short' })}
          </p>
          <p className="text-lg leading-none font-extrabold">{start.getDate()}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="line-clamp-2 text-lg leading-snug font-bold text-slate-900">{event.name}</h3>
          <p className="mt-0.5 text-xs font-medium tracking-wide text-slate-400">{event.code}</p>
        </div>

        <ul className="space-y-1.5 text-sm text-slate-600">
          <li className="flex items-center gap-2">
            <MapPinIcon className="shrink-0 text-slate-400" />
            <span className="truncate">{event.venue}</span>
          </li>
          <li className="flex items-center gap-2">
            <CalendarIcon className="shrink-0 text-slate-400" />
            {formatDate(event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <ClockIcon className="shrink-0 text-slate-400" />
            {formatTime(event.startsAt)}
          </li>
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <div>
            <p className="text-xs text-slate-500">From</p>
            <p className="text-xl font-extrabold text-slate-900">{formatPrice(event.price)}</p>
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

        <button
          type="button"
          className="btn-primary w-full"
          disabled={!availability.bookable}
          onClick={() => onBook(event)}
          title={availability.bookable ? undefined : availability.label}
        >
          Book now
        </button>
      </div>
    </article>
  );
}
