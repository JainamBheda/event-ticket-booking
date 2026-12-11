import type { Booking } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { formatDate, formatDateTime, formatPrice } from '../lib/format';
import { CalendarIcon, MapPinIcon, TicketIcon } from './icons';

interface BookingCardProps {
  booking: Booking;
  onCancel: (booking: Booking) => void;
}

function statusBadge(booking: Booking): { label: string; className: string } {
  if (booking.status === 'cancelled') {
    return { label: 'Cancelled', className: 'bg-rose-50 text-rose-700 ring-rose-200' };
  }
  if (!booking.canCancel) {
    return { label: 'Event started', className: 'bg-slate-100 text-slate-600 ring-slate-200' };
  }
  return { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' };
}

/** One booking, styled like a ticket stub. Cancel is offered only while the server allows it. */
export function BookingCard({ booking, onCancel }: BookingCardProps) {
  const style = CATEGORY_STYLES[booking.event.category];
  const badge = statusBadge(booking);
  const muted = booking.status === 'cancelled';

  return (
    <article className={`card flex flex-col overflow-hidden sm:flex-row ${muted ? 'opacity-75' : ''}`}>
      <div
        className={`flex items-center gap-3 bg-linear-to-br ${style.banner} px-5 py-4 text-white sm:w-44 sm:flex-col sm:items-start sm:justify-center`}
      >
        <span className="text-3xl" aria-hidden="true">
          {style.emoji}
        </span>
        <div>
          <p className="text-xs font-semibold text-white/80 uppercase">{style.label}</p>
          <p className="text-sm font-bold">{formatDate(booking.event.startsAt)}</p>
        </div>
      </div>

      <div className="relative flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:items-center">
        {/* Perforation between stub and body */}
        <div className="absolute top-0 bottom-0 left-0 hidden border-l-2 border-dashed border-slate-200 sm:block" />

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">{booking.event.name}</h3>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${badge.className}`}>
              {badge.label}
            </span>
          </div>
          <ul className="space-y-1 text-sm text-slate-600">
            <li className="flex items-center gap-2">
              <CalendarIcon className="text-slate-400" /> {formatDateTime(booking.event.startsAt)}
            </li>
            <li className="flex items-center gap-2">
              <MapPinIcon className="text-slate-400" /> <span className="truncate">{booking.event.venue}</span>
            </li>
            <li className="flex items-center gap-2">
              <TicketIcon className="text-slate-400" />
              {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} x {formatPrice(booking.unitPrice)}
            </li>
          </ul>
          <p className="text-xs text-slate-400">
            Booking #{booking.id} - booked {formatDateTime(booking.bookedAt)}
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
          <div className="sm:text-right">
            <p className="text-xs text-slate-500">Total paid</p>
            <p className={`text-2xl font-extrabold ${muted ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
              {formatPrice(booking.totalPrice)}
            </p>
          </div>
          {booking.canCancel && (
            <button type="button" className="btn-secondary text-rose-600 hover:bg-rose-50" onClick={() => onCancel(booking)}>
              Cancel booking
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
