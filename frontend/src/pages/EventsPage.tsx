import { useCallback, useEffect, useState } from 'react';
import { eventsApi } from '../api/endpoints';
import type { EventFilters as ApiFilters, EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BookingDialog } from '../components/BookingDialog';
import { EventCard } from '../components/EventCard';
import { EMPTY_FILTERS, EventFilters, hasActiveFilters, type FilterValues } from '../components/EventFilters';
import { errorMessage, FormError } from '../components/FormError';
import { useToast } from '../components/Toast';
import { formatPrice, localDayBoundary } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

/** Form values -> API query: dates become local day boundaries, blanks are dropped by the client. */
function toApiFilters(values: FilterValues): ApiFilters {
  return {
    name: values.name.trim(),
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
  const toast = useToast();
  const wallet = useWallet();
  const [form, setForm] = useState<FilterValues>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<FilterValues>(EMPTY_FILTERS);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<EventItem | null>(null);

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

  async function book(tickets: number) {
    if (!selected) return;
    const booking = await eventsApi.book(selected.id, tickets);
    const booked = `Booked ${tickets} ticket${tickets === 1 ? '' : 's'} for ${selected.name}.`;
    toast.success(
      booking.totalPrice > 0
        ? `${booked} ${formatPrice(booking.totalPrice)} paid from your wallet.`
        : `${booked} Enjoy the show!`,
    );
    setSelected(null);
    void wallet.refresh();
    void load(applied);
  }

  const firstName = user?.name.split(' ')[0];

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-indigo-700 via-violet-700 to-fuchsia-600 px-6 py-10 text-white shadow-xl sm:px-10">
        <div className="relative z-10 max-w-2xl">
          <p className="text-sm font-semibold text-indigo-100">Hi {firstName} 👋</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">Find your next experience</h1>
          <p className="mt-2 text-indigo-100">
            Concerts, conferences, matches and more - pick your seats before they are gone.
          </p>
        </div>
        <div className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute right-24 -bottom-20 size-48 rounded-full bg-fuchsia-300/20 blur-2xl" />
      </section>

      <EventFilters
        values={form}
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
            <div key={index} className="card h-96 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-4xl" aria-hidden="true">
            🔍
          </p>
          <h2 className="mt-3 text-lg font-bold text-slate-900">No events found</h2>
          <p className="mt-1 text-sm text-slate-500">
            {hasActiveFilters(applied)
              ? 'Try a different search or clear the filters.'
              : 'New events are added regularly - check back soon.'}
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500">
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
          onConfirm={book}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
