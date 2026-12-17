import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { MAX_TICKETS_PER_BOOKING, type EventItem, type SeatHold } from '../api/types';
import { formatDateTime, formatMoney, formatPrice } from '../lib/format';
import { errorMessage, FormError } from './FormError';
import { CalendarIcon, MapPinIcon, MinusIcon, PlusIcon, WalletIcon } from './icons';
import { Modal } from './Modal';

interface BookingDialogProps {
  event: EventItem;
  /** The user's wallet balance, or null while it is unknown (the server then decides). */
  walletBalance?: number | null;
  /** Step 1: holds the chosen seats; rejecting keeps the dialog on step 1 and shows the error. */
  onHold: (tickets: number, ticketTypeId: number) => Promise<SeatHold>;
  /** Step 2: pays for the hold; rejecting keeps the dialog open and shows the error. */
  onPay: (hold: SeatHold) => Promise<void>;
  /** Gives held seats back: when the user changes their tickets or closes the dialog before paying. */
  onRelease: (hold: SeatHold) => void;
  onClose: () => void;
}

const HOLD_GONE = ['HOLD_EXPIRED', 'HOLD_RELEASED', 'HOLD_NOT_FOUND'];

function seatsMessage(seats: number): string {
  return seats === 1 ? 'Only 1 seat is available' : `Only ${seats} seats are available`;
}

/** "9:05" */
function formatCountdown(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Milliseconds left until `deadline` (a Date.now() value), ticking every second; null without a deadline. */
function useTimeLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline === null ? null : Math.max(0, deadline - now);
}

/**
 * Two-step checkout, as on real ticketing sites.
 * 1. Choose a ticket type (when there are several) and how many tickets - at least 1, at most the type's
 *    seats left and 10 per booking - with a live total. Paying more than the wallet holds is blocked up front.
 * 2. The seats are held for a few minutes while a countdown runs; pay from the wallet to book them.
 *    Changing tickets or closing the dialog gives the seats back, and so does the timer running out.
 */
export function BookingDialog({ event, walletBalance = null, onHold, onPay, onRelease, onClose }: BookingDialogProps) {
  const [typeId, setTypeId] = useState(
    () => (event.ticketTypes.find((type) => type.seatsAvailable > 0) ?? event.ticketTypes[0]).id,
  );
  const [ticketsText, setTicketsText] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hold, setHold] = useState<{ seats: SeatHold; deadline: number } | null>(null);
  const timeLeft = useTimeLeft(hold?.deadline ?? null);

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
  // Work in paise so e.g. 3 x 19.99 shows exactly 59.97. Once held, the held price is what gets charged.
  const totalPaise = hold
    ? Math.round(hold.seats.totalPrice * 100)
    : validationMessage
      ? 0
      : Math.round(type.price * 100) * tickets;
  const total = totalPaise / 100;
  const balancePaise = walletBalance === null ? null : Math.round(walletBalance * 100);
  const shortfall = balancePaise === null ? 0 : Math.max(0, totalPaise - balancePaise) / 100;
  const balanceAfter = balancePaise === null ? null : (balancePaise - totalPaise) / 100;

  // The hold ran out before payment: the server puts the seats back on sale.
  useEffect(() => {
    if (!hold || timeLeft !== 0) return;
    onRelease(hold.seats);
    setHold(null);
    setSubmitting(false);
    setError('Your seats were held for 10 minutes and have been released. Choose your tickets again.');
  }, [hold, timeLeft, onRelease]);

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

  async function holdSeats() {
    setError(null);
    setSubmitting(true);
    try {
      const seats = await onHold(tickets, type.id);
      // Count down the hold's length from now, so a device clock that is off doesn't cut it short.
      const length = Date.parse(seats.expiresAt) - Date.parse(seats.createdAt);
      setHold({ seats, deadline: Date.now() + length });
    } catch (caught) {
      setError(errorMessage(caught));
    }
    setSubmitting(false);
  }

  async function pay() {
    if (!hold) return;
    setError(null);
    setSubmitting(true);
    try {
      await onPay(hold.seats);
    } catch (caught) {
      if (caught instanceof ApiError && HOLD_GONE.includes(caught.code)) setHold(null);
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  function changeTickets() {
    if (hold) onRelease(hold.seats);
    setHold(null);
    setError(null);
  }

  function close() {
    if (hold) onRelease(hold.seats);
    onClose();
  }

  const walletSummary = walletBalance !== null && (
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
  );

  const totalRow = (
    <div className="flex items-center justify-between rounded-2xl border border-paper-300 bg-paper-200 px-4 py-3">
      <span className="text-sm font-medium text-ink-600">Total</span>
      <span data-testid="booking-total" className="font-display text-2xl font-bold text-ink-900">
        {formatPrice(total)}
      </span>
    </div>
  );

  return (
    <Modal title={event.name} eyebrow={hold ? 'Pay for your tickets' : 'Book tickets'} onClose={close}>
      <div className="space-y-5">
        <ul className="space-y-1.5 rounded-2xl bg-paper-100 p-4 text-sm text-ink-600">
          <li className="flex items-center gap-2">
            <CalendarIcon className="text-ink-400" /> {formatDateTime(event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <MapPinIcon className="text-ink-400" /> {event.venue}
          </li>
        </ul>

        {hold ? (
          <>
            <div className="flex items-center justify-between rounded-2xl bg-lime-100 px-4 py-3 ring-1 ring-lime-400">
              <div>
                <p className="text-sm font-semibold text-ink-900">Your seats are held</p>
                <p className="text-xs text-ink-600">Pay before the timer ends or they go back on sale.</p>
              </div>
              <span
                role="timer"
                aria-label="Time left to pay"
                data-testid="hold-countdown"
                className="font-display text-2xl font-bold tabular-nums text-ink-950"
              >
                {formatCountdown(timeLeft ?? 0)}
              </span>
            </div>
            <p className="text-sm text-ink-700">
              <strong className="text-ink-950">
                {hold.seats.tickets} x {event.ticketTypes.length > 1 ? `${hold.seats.ticketType.name} ` : ''}
                ticket{hold.seats.tickets === 1 ? '' : 's'}
              </strong>{' '}
              at {formatPrice(hold.seats.unitPrice)} each
            </p>
          </>
        ) : (
          <>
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
          </>
        )}

        {totalRow}
        {walletSummary}
        <FormError message={error} />

        {hold ? (
          <div className="flex gap-3">
            <button type="button" className="btn-secondary flex-1" onClick={changeTickets} disabled={submitting}>
              Change tickets
            </button>
            <button type="button" className="btn-primary flex-1" onClick={pay} disabled={submitting || shortfall > 0}>
              {submitting ? 'Paying...' : total > 0 ? `Pay ${formatPrice(total)} & confirm booking` : 'Confirm booking'}
            </button>
          </div>
        ) : (
          <div className="flex gap-3">
            <button type="button" className="btn-secondary flex-1" onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary flex-1"
              onClick={holdSeats}
              disabled={Boolean(validationMessage) || submitting || shortfall > 0}
            >
              {submitting ? 'Holding seats...' : 'Continue to payment'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
