import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { bookingsApi } from '../api/endpoints';
import type { Booking } from '../api/types';
import { BookingCard } from '../components/BookingCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { errorMessage, FormError } from '../components/FormError';
import { useToast } from '../components/Toast';
import { formatDateTime, formatMoney, formatPrice } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

export function MyBookingsPage() {
  const toast = useToast();
  const { refresh: refreshWallet } = useWallet();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBookings(await bookingsApi.mine());
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancelBooking() {
    if (!toCancel) return;
    const { refund } = await bookingsApi.cancel(toCancel.id);
    const released = `${toCancel.tickets} ticket${toCancel.tickets === 1 ? ' has' : 's have'} been released`;
    toast.success(
      refund > 0
        ? `Booking cancelled. ${released} and ${formatMoney(refund)} refunded to your wallet.`
        : `Booking cancelled. ${released}.`,
    );
    setToCancel(null);
    void refreshWallet();
    void load();
  }

  const active = bookings.filter((booking) => booking.canCancel);
  const activeTickets = active.reduce((sum, booking) => sum + booking.tickets, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">My bookings</h1>
          <p className="mt-1 text-slate-500">Your tickets, past and upcoming.</p>
        </div>
        {!loading && bookings.length > 0 && (
          <dl className="flex gap-3">
            <div className="card px-4 py-2 text-center">
              <dt className="text-xs text-slate-500">Upcoming</dt>
              <dd className="text-lg font-extrabold text-slate-900">{active.length}</dd>
            </div>
            <div className="card px-4 py-2 text-center">
              <dt className="text-xs text-slate-500">Tickets</dt>
              <dd className="text-lg font-extrabold text-slate-900">{activeTickets}</dd>
            </div>
          </dl>
        )}
      </div>

      <FormError message={error} />

      {loading ? (
        <div className="space-y-4" aria-label="Loading bookings">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="card h-36 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-4xl" aria-hidden="true">
            🎟️
          </p>
          <h2 className="mt-3 text-lg font-bold text-slate-900">No bookings yet</h2>
          <p className="mt-1 text-sm text-slate-500">When you book tickets, they will show up here.</p>
          <Link to="/" className="btn-primary mt-6">
            Browse events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onCancel={setToCancel} />
          ))}
        </div>
      )}

      {toCancel && (
        <ConfirmDialog
          title="Cancel this booking?"
          confirmLabel="Yes, cancel"
          cancelLabel="Keep booking"
          onConfirm={cancelBooking}
          onClose={() => setToCancel(null)}
        >
          <p>
            Your {toCancel.tickets} ticket{toCancel.tickets === 1 ? '' : 's'} for{' '}
            <strong className="text-slate-900">{toCancel.event.name}</strong> on{' '}
            {formatDateTime(toCancel.event.startsAt)} ({formatPrice(toCancel.totalPrice)}) will be released.
            This can't be undone.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
