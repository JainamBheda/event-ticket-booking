import { useCallback, useEffect, useState } from 'react';
import { eventsApi } from '../api/endpoints';
import type { EventFilters as ApiFilters, CityCount, EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BookingDialog } from '../components/BookingDialog';
import { EventCard } from '../components/EventCard';
import { EMPTY_FILTERS, EventFilters, hasActiveFilters, type FilterValues } from '../components/EventFilters';
import { errorMessage, FormError } from '../components/FormError';
import { useCheckout } from '../booking/useCheckout';
import { localDayBoundary } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

/** Form values -> API query: dates become local day boundaries, blanks are dropped by the client. */
function toApiFilters(values: FilterValues): ApiFilters {
  return {
    name: values.name.trim(),
    city: values.city,
    venue: values.venue.trim(),
    category: values.category,
    from: values.from ? localDayBoundary(values.from, 'start') : '',
    to: values.to ? localDayBoundary(values.to, 'end') : '',
    minPrice: values.minPrice,
    maxPrice: values.maxPrice,
  };
}

export function EventsPage() {
  const { user } = useAuth();
  const wallet = useWallet();
  const [form, setForm] = useState<FilterValues>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<FilterValues>(EMPTY_FILTERS);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [cities, setCities] = useState<CityCount[]>([]);

  useEffect(() => {
    // The city picker is a convenience: without it the page still lists every event.
    void (async () => {
      try {
        setCities((await eventsApi.cities()) ?? []);
      } catch {
        setCities([]);
      }
    })();
  }, []);

  const load = useCallback(async (filters: FilterValues) => {
    setLoading(true);
    setError(null);
    try {
      setEvents(
        hasActiveFilters(filters) ? await eventsApi.search(toApiFilters(filters)) : await eventsApi.list(),
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(applied);
  }, [applied, load]);

  const reload = useCallback(() => {
    setSelected(null);
    void load(applied);
  }, [applied, load]);
  const checkout = useCheckout(reload);

  const firstName = user?.name.split(' ')[0];

  return (
    <div className="space-y-8">
      <section className="dot-grid relative overflow-hidden rounded-3xl bg-ink-950 px-6 py-12 text-paper-50 shadow-xl sm:px-10">
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-ink-700 bg-ink-900 px-3 py-1 text-xs font-semibold text-ink-200">
            <span className="size-1.5 animate-pulse rounded-full bg-lime-400" aria-hidden="true" />
            Hi {firstName} - new events every week
          </p>
          <h1 className="mt-4 text-4xl leading-tight font-bold sm:text-5xl">
            Find your next <span className="highlight">experience</span>
          </h1>
          <p className="mt-3 max-w-xl text-ink-300">
            Concerts, comedy, matches and more in your city - pick your seats before they are gone.
          </p>
        </div>
        <div className="pointer-events-none absolute -right-20 -bottom-24 size-80 rounded-full bg-lime-400/20 blur-3xl" />
        <div className="pointer-events-none absolute top-6 right-10 hidden text-8xl opacity-20 sm:block" aria-hidden="true">
          🎟️
        </div>
      </section>

      <EventFilters
        values={form}
        cities={cities}
        onChange={setForm}
        onSearch={(values) => setApplied({ ...values })}
        onClear={() => {
          setForm(EMPTY_FILTERS);
          setApplied(EMPTY_FILTERS);
        }}
      />

      <FormError message={error} />

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading events">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="card h-96 animate-pulse bg-paper-200" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-4xl" aria-hidden="true">
            🔍
          </p>
          <h2 className="mt-3 text-lg font-bold text-ink-900">No events found</h2>
          <p className="mt-1 text-sm text-ink-500">
            {hasActiveFilters(applied)
              ? 'Try a different search or clear the filters.'
              : 'New events are added regularly - check back soon.'}
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-ink-500">
            {events.length} event{events.length === 1 ? '' : 's'}
            {hasActiveFilters(applied) ? ' match your search' : ' coming up'}
          </p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} onBook={setSelected} />
            ))}
          </div>
        </>
      )}

      {selected && (
        <BookingDialog
          event={selected}
          walletBalance={wallet.balance}
          onHold={(tickets, ticketTypeId) => checkout.hold(selected, tickets, ticketTypeId)}
          onPay={(hold) => checkout.pay(selected, hold)}
          onRelease={checkout.release}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
