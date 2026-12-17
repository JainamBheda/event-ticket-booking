import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { ticketsApi } from '../api/endpoints';
import type { TicketCheck } from '../api/types';
import { errorMessage } from '../components/FormError';
import { CalendarIcon, MapPinIcon, TicketIcon } from '../components/icons';
import { formatDateTime } from '../lib/format';

type State =
  | { kind: 'loading' }
  | { kind: 'found'; ticket: TicketCheck }
  | { kind: 'invalid' }
  | { kind: 'error'; message: string };

/**
 * Public page a ticket's QR code opens (as staff at the door would scan it): says whether the ticket is
 * genuine and still valid. Works without logging in and shows nothing private.
 */
export function TicketCheckPage() {
  const { code = '' } = useParams();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    setState({ kind: 'loading' });
    ticketsApi
      .check(code)
      .then((ticket) => active && setState({ kind: 'found', ticket }))
      .catch((caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 404) setState({ kind: 'invalid' });
        else setState({ kind: 'error', message: errorMessage(caught) });
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div className="min-h-screen bg-paper-100 px-4 py-10">
      <div className="mx-auto max-w-md space-y-5">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold text-ink-950">
          <span className="grid size-9 place-items-center rounded-xl bg-lime-400 text-ink-950">
            <TicketIcon className="size-5" />
          </span>
          TicketNest
        </Link>

        <section className="card overflow-hidden" aria-live="polite">
          {state.kind === 'loading' && <p className="p-6 text-ink-500">Checking ticket...</p>}
          {state.kind === 'error' && <p className="p-6 text-red-700">Could not check this ticket: {state.message}</p>}
          {state.kind === 'invalid' && (
            <Verdict tone="bad" title="Not a valid ticket">
              This code doesn't match any TicketNest ticket. It may have been mistyped or altered.
            </Verdict>
          )}
          {state.kind === 'found' && <TicketDetails ticket={state.ticket} />}
        </section>

        <p className="rounded-xl bg-paper-200 px-4 py-3 text-xs text-ink-600">
          TicketNest is a demo booking site paid with demo money: its tickets are not valid for entry to the real
          events.
        </p>
      </div>
    </div>
  );
}

function TicketDetails({ ticket }: { ticket: TicketCheck }) {
  const valid = ticket.status === 'confirmed';
  const kind = ticket.ticketTypeName ? `${ticket.ticketTypeName} ` : '';
  const place = ticket.event.city && !ticket.event.venue.includes(ticket.event.city)
    ? `${ticket.event.venue}, ${ticket.event.city}`
    : ticket.event.venue;
  return (
    <>
      <Verdict tone={valid ? 'good' : 'bad'} title={valid ? 'Valid ticket' : 'Cancelled ticket'}>
        {valid ? 'This booking is confirmed.' : 'This booking was cancelled, so the ticket is no longer valid.'}
      </Verdict>
      <div className="space-y-3 border-t border-paper-200 p-6">
        <h1 className="text-2xl font-bold text-ink-950">{ticket.event.name}</h1>
        <ul className="space-y-1.5 text-sm text-ink-600">
          <li className="flex items-center gap-2">
            <CalendarIcon className="text-ink-400" /> {formatDateTime(ticket.event.startsAt)}
          </li>
          <li className="flex items-center gap-2">
            <MapPinIcon className="text-ink-400" /> {place}
          </li>
        </ul>
        <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-paper-100 p-4 text-sm">
          <div>
            <dt className="text-xs text-ink-500">Tickets</dt>
            <dd className="font-semibold text-ink-900">
              {ticket.tickets} x {kind}ticket{ticket.tickets === 1 ? '' : 's'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Holder</dt>
            <dd className="font-semibold text-ink-900">{ticket.holder}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Booking</dt>
            <dd className="font-semibold text-ink-900">#{ticket.bookingId}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Code</dt>
            <dd className="font-mono text-xs break-all text-ink-900">{ticket.code}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}

function Verdict({ tone, title, children }: { tone: 'good' | 'bad'; title: string; children: React.ReactNode }) {
  const style = tone === 'good' ? 'bg-lime-100 text-ink-950' : 'bg-red-50 text-red-900';
  return (
    <div className={`flex items-start gap-3 p-6 ${style}`}>
      <span
        aria-hidden="true"
        className={`grid size-10 shrink-0 place-items-center rounded-full text-xl font-bold ${
          tone === 'good' ? 'bg-lime-400 text-ink-950' : 'bg-red-600 text-white'
        }`}
      >
        {tone === 'good' ? '✓' : '✕'}
      </span>
      <div>
        <p className="text-lg font-bold">{title}</p>
        <p className="text-sm">{children}</p>
      </div>
    </div>
  );
}
