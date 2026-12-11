import { useState } from 'react';
import { Link } from 'react-router';
import type { EventItem } from '../api/types';
import { formatDateTime, formatMoney, formatPrice } from '../lib/format';
import { errorMessage, FormError } from './FormError';
import { CalendarIcon, MapPinIcon, MinusIcon, PlusIcon, WalletIcon } from './icons';
import { Modal } from './Modal';

interface BookingDialogProps {
  event: EventItem;
  /** The user's wallet balance, or null while it is unknown (the server then decides). */
  walletBalance?: number | null;
  /** Books the tickets; rejecting keeps the dialog open and shows the error. */
  onConfirm: (tickets: number) => Promise<void>;
  onClose: () => void;
}

function seatsMessage(seats: number): string {
  return seats === 1 ? 'Only 1 seat is available' : `Only ${seats} seats are available`;
}

/**
 * Lets the user choose how many tickets to book, within 1..seats available, with a live total,
 * and pay for them from the wallet. Paying more than the wallet holds is blocked up front.
 */
export function BookingDialog({ event, walletBalance = null, onConfirm, onClose }: BookingDialogProps) {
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
  // Work in paise so e.g. 3 x 19.99 shows exactly 59.97.
  const totalPaise = validationMessage ? 0 : Math.round(event.price * 100) * tickets;
  const total = totalPaise / 100;
  const balancePaise = walletBalance === null ? null : Math.round(walletBalance * 100);
  const shortfall = balancePaise === null ? 0 : Math.max(0, totalPaise - balancePaise) / 100;
  const balanceAfter = balancePaise === null ? null : (balancePaise - totalPaise) / 100;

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
        <ul className="space-y-1.5 rounded-2xl bg-cream-100 p-4 text-sm text-navy-600">
          <li className="flex items-center gap-2">
            <CalendarIcon className="text-navy-400" /> {formatDateTime(event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <MapPinIcon className="text-navy-400" /> {event.venue}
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
            className={`mt-2 text-xs ${validationMessage ? 'font-medium text-red-700' : 'text-navy-500'}`}
          >
            {validationMessage ?? `${maxTickets} seat${maxTickets === 1 ? '' : 's'} left at ${formatPrice(event.price)} each`}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-cream-300 bg-cream-200 px-4 py-3">
          <span className="text-sm font-medium text-navy-600">Total</span>
          <span data-testid="booking-total" className="text-2xl font-extrabold text-navy-900">
            {formatPrice(total)}
          </span>
        </div>

        {walletBalance !== null && (
          <div className="rounded-2xl border border-cream-300 px-4 py-3 text-sm">
            <dl className="space-y-1.5">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-navy-600">
                  <WalletIcon className="text-navy-400" /> Wallet balance
                </dt>
                <dd data-testid="wallet-balance-before" className="font-semibold text-navy-900">
                  {formatMoney(walletBalance)}
                </dd>
              </div>
              {shortfall === 0 && balanceAfter !== null && (
                <div className="flex items-center justify-between">
                  <dt className="text-navy-600">After this booking</dt>
                  <dd data-testid="wallet-balance-after" className="font-semibold text-navy-900">
                    {formatMoney(balanceAfter)}
                  </dd>
                </div>
              )}
            </dl>
            {shortfall > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-coral-50 px-3 py-2 text-navy-800 ring-1 ring-coral-200">
                <p>Not enough money: add {formatMoney(shortfall)} more to your wallet to book.</p>
                <Link to="/wallet" className="font-bold text-coral-700 underline underline-offset-2 hover:text-coral-600">
                  Add money
                </Link>
              </div>
            )}
          </div>
        )}

        <FormError message={error} />

        <div className="flex gap-3">
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={confirm}
            disabled={Boolean(validationMessage) || submitting || shortfall > 0}
          >
            {submitting ? 'Paying...' : total > 0 ? `Pay ${formatPrice(total)} & confirm booking` : 'Confirm booking'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
