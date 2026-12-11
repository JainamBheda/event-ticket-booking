import { useState } from 'react';
import type { EventItem } from '../api/types';
import { formatDateTime, formatPrice } from '../lib/format';
import { errorMessage, FormError } from './FormError';
import { CalendarIcon, MapPinIcon, MinusIcon, PlusIcon } from './icons';
import { Modal } from './Modal';

interface BookingDialogProps {
  event: EventItem;
  /** Books the tickets; rejecting keeps the dialog open and shows the error. */
  onConfirm: (tickets: number) => Promise<void>;
  onClose: () => void;
}

function seatsMessage(seats: number): string {
  return seats === 1 ? 'Only 1 seat is available' : `Only ${seats} seats are available`;
}

/** Lets the user choose how many tickets to book, within 1..seats available, with a live total. */
export function BookingDialog({ event, onConfirm, onClose }: BookingDialogProps) {
  const maxTickets = event.seatsAvailable;
  const [ticketsText, setTicketsText] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const tickets = Number(ticketsText);
  const validationMessage = !Number.isInteger(tickets) || tickets < 1
    ? 'Choose at least 1 ticket'
    : tickets > maxTickets
      ? seatsMessage(maxTickets)
      : null;
  // Multiply in paise so e.g. 3 x 19.99 shows exactly 59.97.
  const total = validationMessage ? 0 : (Math.round(event.price * 100) * tickets) / 100;

  const step = (delta: number) => {
    const current = Number.isInteger(tickets) ? tickets : 1;
    setTicketsText(String(Math.min(maxTickets, Math.max(1, current + delta))));
  };

  async function confirm() {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(tickets);
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <Modal title={event.name} eyebrow="Book tickets" onClose={onClose}>
      <div className="space-y-5">
        <ul className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
          <li className="flex items-center gap-2">
            <CalendarIcon className="text-slate-400" /> {formatDateTime(event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <MapPinIcon className="text-slate-400" /> {event.venue}
          </li>
        </ul>

        <div>
          <label htmlFor="ticket-count" className="label">
            Number of tickets
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="btn-secondary size-11 p-0"
              onClick={() => step(-1)}
              disabled={!Number.isInteger(tickets) || tickets <= 1}
              aria-label="Remove a ticket"
            >
              <MinusIcon />
            </button>
            <input
              id="ticket-count"
              type="number"
              inputMode="numeric"
              min={1}
              max={maxTickets}
              className="input w-24 text-center text-lg font-bold"
              value={ticketsText}
              onChange={(e) => setTicketsText(e.target.value)}
              aria-invalid={Boolean(validationMessage)}
              aria-describedby="ticket-help"
            />
            <button
              type="button"
              className="btn-secondary size-11 p-0"
              onClick={() => step(1)}
              disabled={Number.isInteger(tickets) && tickets >= maxTickets}
              aria-label="Add a ticket"
            >
              <PlusIcon />
            </button>
          </div>
          <p
            id="ticket-help"
            className={`mt-2 text-xs ${validationMessage ? 'font-medium text-rose-600' : 'text-slate-500'}`}
          >
            {validationMessage ?? `${maxTickets} seat${maxTickets === 1 ? '' : 's'} left at ${formatPrice(event.price)} each`}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
          <span className="text-sm font-medium text-slate-600">Total</span>
          <span data-testid="booking-total" className="text-2xl font-extrabold text-slate-900">
            {formatPrice(total)}
          </span>
        </div>

        <FormError message={error} />

        <div className="flex gap-3">
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={confirm}
            disabled={Boolean(validationMessage) || submitting}
          >
            {submitting ? 'Booking...' : 'Confirm booking'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
