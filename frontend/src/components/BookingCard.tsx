import type { Booking } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { formatDate, formatDateTime, formatPrice } from '../lib/format';
import { CalendarIcon, DownloadIcon, MailIcon, MapPinIcon, TicketIcon } from './icons';

interface BookingCardProps {
  booking: Booking;
  onCancel: (booking: Booking) => void;
  onDownloadTicket: (booking: Booking) => void;
  onEmailTicket: (booking: Booking) => void;
  /** A ticket action for this booking is in progress. */
  busy?: boolean;
}

function hasStarted(booking: Booking): boolean {
  return new Date(booking.event.startsAt).getTime() <= Date.now();
}

function statusBadge(booking: Booking): { label: string; className: string } {
  if (booking.status === 'cancelled') {
    return { label: 'Cancelled', className: 'bg-paper-200 text-ink-500 ring-paper-300' };
  }
  if (hasStarted(booking)) {
    return { label: 'Event started', className: 'bg-ink-50 text-ink-600 ring-ink-100' };
  }
  return { label: 'Confirmed', className: 'bg-ink-900 text-paper-50 ring-ink-900' };
}

/** One line on what cancelling would give back, for bookings that are still upcoming. */
function refundNote(booking: Booking): string | null {
  if (booking.status !== 'confirmed' || hasStarted(booking)) return null;
  const { refundPercent, refundAmount, fullRefundUntil } = booking.cancellation;
  if (!booking.canCancel) return 'Cancellation closed (2 hours before the event)';
  if (refundPercent === 100) return `Full refund if cancelled before ${formatDateTime(fullRefundUntil)}`;
  return `Cancel now for a ${refundPercent}% refund (${formatPrice(refundAmount)})`;
}

/** One booking, styled like a ticket stub. Cancel is offered only while the server allows it. */
export function BookingCard({ booking, onCancel, onDownloadTicket, onEmailTicket, busy = false }: BookingCardProps) {
  const style = CATEGORY_STYLES[booking.event.category];
  const badge = statusBadge(booking);
  const muted = booking.status === 'cancelled';
  const note = refundNote(booking);

  return (
    <article className={`card flex flex-col overflow-hidden sm:flex-row ${muted ? 'opacity-75' : ''}`}>
      <div
        className={`flex items-center gap-3 bg-linear-to-br ${style.banner} px-5 py-4 text-paper-50 sm:w-44 sm:flex-col sm:items-start sm:justify-center`}
      >
        <span className="text-3xl" aria-hidden="true">
          {style.emoji}
        </span>
        <div>
          <p className="text-xs font-semibold text-paper-200 uppercase">{style.label}</p>
          <p className="text-sm font-bold">{formatDate(booking.event.startsAt)}</p>
        </div>
      </div>

      <div className="relative flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:items-center">
        {/* Perforation between stub and body */}
        <div className="absolute top-0 bottom-0 left-0 hidden border-l-2 border-dashed border-paper-300 sm:block" />

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-ink-900">{booking.event.name}</h3>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${badge.className}`}>
              {badge.label}
            </span>
          </div>
          <ul className="space-y-1 text-sm text-ink-600">
            <li className="flex items-center gap-2">
              <CalendarIcon className="text-ink-400" /> {formatDateTime(booking.event.startsAt)}
            </li>
            <li className="flex items-center gap-2">
              <MapPinIcon className="text-ink-400" /> <span className="truncate">{booking.event.venue}</span>
            </li>
            <li className="flex items-center gap-2">
              <TicketIcon className="text-ink-400" />
              {booking.tickets} {booking.ticketType && booking.ticketType.name !== 'General' ? `${booking.ticketType.name} ` : ''}
              ticket{booking.tickets === 1 ? '' : 's'} x {formatPrice(booking.unitPrice)}
            </li>
          </ul>
          <p className="text-xs text-ink-400">
            Booking #{booking.id} - booked {formatDateTime(booking.bookedAt)}
          </p>
          {note && <p className="text-xs font-medium text-ink-600">{note}</p>}
          {booking.status === 'confirmed' && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => onDownloadTicket(booking)}
                disabled={busy}
                aria-label={`Download e-ticket for ${booking.event.name}`}
              >
                <DownloadIcon /> E-ticket (PDF)
              </button>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => onEmailTicket(booking)}
                disabled={busy}
                aria-label={`Email e-ticket for ${booking.event.name}`}
              >
                <MailIcon /> Email it to me
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
          <div className="sm:text-right">
            <p className="text-xs text-ink-500">Total paid</p>
            <p className={`font-display text-2xl font-bold ${muted ? 'text-ink-400 line-through' : 'text-ink-900'}`}>
              {formatPrice(booking.totalPrice)}
            </p>
          </div>
          {booking.canCancel && (
            <button type="button" className="btn-secondary text-red-700 hover:bg-red-50" onClick={() => onCancel(booking)}>
              Cancel booking
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
