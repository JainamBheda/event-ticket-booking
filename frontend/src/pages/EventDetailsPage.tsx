import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { eventsApi } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { useCheckout } from '../booking/useCheckout';
import { BookingDialog } from '../components/BookingDialog';
import { EventPoster } from '../components/EventPoster';
import { errorMessage, FormError } from '../components/FormError';
import { CalendarIcon, MapPinIcon, SeatIcon, TicketIcon } from '../components/icons';
import { CATEGORY_STYLES } from '../lib/categories';
import { formatSchedule, mapsUrl, venueWithCity } from '../lib/eventDetails';
import { getAvailability } from '../lib/eventAvailability';
import { formatPrice } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

/** Everything about one event: poster, when and where (with a map link), the description, and booking. */
export function EventDetailsPage() {
  const { id } = useParams();
  const wallet = useWallet();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setEvent(await eventsApi.get(Number(id)));
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const reload = useCallback(() => {
    setBooking(false);
    void load();
  }, [load]);
  const checkout = useCheckout(reload);

  if (error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <FormError message={error} />
      </div>
    );
  }
  if (!event) {
    return <div className="card h-96 animate-pulse bg-paper-200" aria-label="Loading event" />;
  }

  const style = CATEGORY_STYLES[event.category];
  const availability = getAvailability(event);

  return (
    <div className="space-y-6">
      <BackLink />

      <div className="relative overflow-hidden rounded-3xl shadow-xl">
        <EventPoster event={event} className="aspect-[21/9] w-full" emojiClassName="text-[10rem]" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <article className="space-y-6 lg:col-span-2">
          <div>
            <p className="inline-flex items-center gap-1 rounded-full bg-paper-200 px-2.5 py-1 text-xs font-semibold text-ink-800">
              <span aria-hidden="true">{style.emoji}</span> {style.label}
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">{event.name}</h1>
            <p className="mt-1 text-xs font-medium tracking-wide text-ink-400">{event.code}</p>
          </div>

          <ul className="card space-y-3 p-5 text-ink-700">
            <li className="flex items-start gap-3">
              <CalendarIcon className="mt-0.5 shrink-0 text-ink-400" />
              <span>{formatSchedule(event)}</span>
            </li>
            <li className="flex items-start gap-3">
              <MapPinIcon className="mt-0.5 shrink-0 text-ink-400" />
              <span>
                {venueWithCity(event)}
                <a href={mapsUrl(event)} target="_blank" rel="noreferrer" className="link ml-2 text-sm whitespace-nowrap">
                  Open in Google Maps ↗
                </a>
              </span>
            </li>
          </ul>

          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="text-lg font-bold text-ink-900">
              About this event
            </h2>
            <p className="mt-2 leading-relaxed whitespace-pre-line text-ink-600">
              {event.description ?? 'The organiser has not added a description yet.'}
            </p>
          </section>

          {event.source && (
            <p className="rounded-2xl bg-paper-100 px-4 py-3 text-sm text-ink-600">
              This is a real upcoming event. Its details and poster come from its public listing on{' '}
              <a href={event.source.url} target="_blank" rel="noreferrer" className="link">
                {event.source.name} ↗
              </a>
              . Bookings here are a demo paid with demo money: to attend, buy tickets from {event.source.name}.
            </p>
          )}
        </article>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card space-y-4 p-5">
            <div>
              <p className="text-xs text-ink-500">{event.ticketTypes.length > 1 ? 'Tickets from' : 'Ticket price'}</p>
              <p className="font-display text-3xl font-bold text-ink-950">{formatPrice(event.price)}</p>
            </div>
            {event.ticketTypes.length > 1 && (
              <ul aria-label="Ticket types" className="divide-y divide-paper-200 rounded-xl border border-paper-200 text-sm">
                {event.ticketTypes.map((type) => (
                  <li key={type.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="font-semibold text-ink-800">{type.name}</span>
                    <span className={type.seatsAvailable === 0 ? 'text-ink-400' : 'font-bold text-ink-950'}>
                      {type.seatsAvailable === 0 ? 'Sold out' : formatPrice(type.price)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-center gap-2 text-sm text-ink-600">
              <SeatIcon className="text-ink-400" /> {availability.label}
            </p>
            <button
              type="button"
              className="btn-primary w-full"
              disabled={!availability.bookable}
              onClick={() => setBooking(true)}
            >
              <TicketIcon /> Book tickets
            </button>
            <div className="border-t border-paper-200 pt-3 text-xs text-ink-500">
              <p className="font-semibold text-ink-700">Cancellation policy</p>
              <p>Full refund up to 48 hours before the event, 50% up to 2 hours before. Max 10 tickets per person.</p>
            </div>
          </div>
        </aside>
      </div>

      {booking && (
        <BookingDialog
          event={event}
          walletBalance={wallet.balance}
          onHold={(tickets, ticketTypeId) => checkout.hold(event, tickets, ticketTypeId)}
          onPay={(hold) => checkout.pay(event, hold)}
          onRelease={checkout.release}
          onClose={() => setBooking(false)}
        />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/" className="link text-sm">
      ← All events
    </Link>
  );
}
