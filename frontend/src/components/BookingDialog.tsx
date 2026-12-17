import { useState } from 'react';
import { Link } from 'react-router';
import { MAX_TICKETS_PER_BOOKING, type EventItem } from '../api/types';
import { formatDateTime, formatMoney, formatPrice } from '../lib/format';
import { errorMessage, FormError } from './FormError';
import { CalendarIcon, MapPinIcon, MinusIcon, PlusIcon, WalletIcon } from './icons';
import { Modal } from './Modal';

interface BookingDialogProps {
  event: EventItem;
  /** The user's wallet balance, or null while it is unknown (the server then decides). */
  walletBalance?: number | null;
  /** Books the tickets of the chosen type; rejecting keeps the dialog open and shows the error. */
  onConfirm: (tickets: number, ticketTypeId: number) => Promise<void>;
  onClose: () => void;
}

function seatsMessage(seats: number): string {
  return seats === 1 ? 'Only 1 seat is available' : `Only ${seats} seats are available`;
}

/**
 * Lets the user choose a ticket type (when there are several) and how many tickets to book - at least 1,
 * at most the type's seats left and 10 per booking - with a live total, and pay for them from the wallet.
 * Paying more than the wallet holds is blocked up front.
 */
export function BookingDialog({ event, walletBalance = null, onConfirm, onClose }: BookingDialogProps) {
  const [typeId, setTypeId] = useState(
    () => (event.ticketTypes.find((type) => type.seatsAvailable > 0) ?? event.ticketTypes[0]).id,
  );
  const [ticketsText, setTicketsText] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const type = event.ticketTypes.find((candidate) => candidate.id === typeId) ?? event.ticketTypes[0];
  const maxTickets = Math.min(type.seatsAvailable, MAX_TICKETS_PER_BOOKING);
  const tickets = Number(ticketsText);
  const validationMessage = !Number.isInteger(tickets) || tickets < 1
    ? 'Choose at least 1 ticket'
    : tickets > type.seatsAvailable
      ? seatsMessage(type.seatsAvailable)
      : tickets > MAX_TICKETS_PER_BOOKING
        ? `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets at a time`
        : null;
  // Work in paise so e.g. 3 x 19.99 shows exactly 59.97.
  const totalPaise = validationMessage ? 0 : Math.round(type.price * 100) * tickets;
  const total = totalPaise / 100;
  const balancePaise = walletBalance === null ? null : Math.round(walletBalance * 100);
  const shortfall = balancePaise === null ? 0 : Math.max(0, totalPaise - balancePaise) / 100;
  const balanceAfter = balancePaise === null ? null : (balancePaise - totalPaise) / 100;

  const step = (delta: number) => {
    const current = Number.isInteger(tickets) ? tickets : 1;
    setTicketsText(String(Math.min(maxTickets, Math.max(1, current + delta))));
  };

  const pickType = (id: number) => {
    setTypeId(id);
    const seats = event.ticketTypes.find((candidate) => candidate.id === id)?.seatsAvailable ?? 1;
    const limit = Math.max(1, Math.min(seats, MAX_TICKETS_PER_BOOKING));
    if (Number.isInteger(tickets) && tickets > limit) setTicketsText(String(limit));
  };

  async function confirm() {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(tickets, type.id);
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <Modal title={event.name} eyebrow="Book tickets" onClose={onClose}>
      <div className="space-y-5">
        <ul className="space-y-1.5 rounded-2xl bg-paper-100 p-4 text-sm text-ink-600">
          <li className="flex items-center gap-2">
            <CalendarIcon className="text-ink-400" /> {formatDateTime(event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <MapPinIcon className="text-ink-400" /> {event.venue}
          </li>
        </ul>

        {event.ticketTypes.length > 1 && (
          <fieldset>
            <legend className="label">Ticket type</legend>
            <div className="space-y-2">
              {event.ticketTypes.map((option) => {
                const soldOut = option.seatsAvailable === 0;
                const chosen = option.id === type.id;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      chosen ? 'border-ink-950 bg-paper-100 ring-1 ring-ink-950' : 'border-paper-300 hover:border-ink-400'
                    } ${soldOut ? 'cursor-not-allowed opacity-50' : ''}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="ticket-type"
                        value={option.id}
                        checked={chosen}
                        disabled={soldOut}
                        onChange={() => pickType(option.id)}
                        className="accent-ink-950"
                      />
                      <span className="font-semibold text-ink-900">{option.name}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-bold text-ink-950">{formatPrice(option.price)}</span>
                      <span className="block text-xs text-ink-500">
                        {soldOut ? 'Sold out' : `${option.seatsAvailable} left`}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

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
            className={`mt-2 text-xs ${validationMessage ? 'font-medium text-red-700' : 'text-ink-500'}`}
          >
            {validationMessage ??
              `${type.seatsAvailable} seat${type.seatsAvailable === 1 ? '' : 's'} left at ${formatPrice(type.price)} each` +
                ` - up to ${MAX_TICKETS_PER_BOOKING} per booking`}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-paper-300 bg-paper-200 px-4 py-3">
          <span className="text-sm font-medium text-ink-600">Total</span>
          <span data-testid="booking-total" className="font-display text-2xl font-bold text-ink-900">
            {formatPrice(total)}
          </span>
        </div>

        {walletBalance !== null && (
          <div className="rounded-2xl border border-paper-300 px-4 py-3 text-sm">
            <dl className="space-y-1.5">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-ink-600">
                  <WalletIcon className="text-ink-400" /> Wallet balance
                </dt>
                <dd data-testid="wallet-balance-before" className="font-semibold text-ink-900">
                  {formatMoney(walletBalance)}
                </dd>
              </div>
              {shortfall === 0 && balanceAfter !== null && (
                <div className="flex items-center justify-between">
                  <dt className="text-ink-600">After this booking</dt>
                  <dd data-testid="wallet-balance-after" className="font-semibold text-ink-900">
                    {formatMoney(balanceAfter)}
                  </dd>
                </div>
              )}
            </dl>
            {shortfall > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-lime-100 px-3 py-2 text-ink-900 ring-1 ring-lime-400">
                <p>Not enough money: add {formatMoney(shortfall)} more to your wallet to book.</p>
                <Link to="/wallet" className="link">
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
