import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { bookingsApi } from '../api/endpoints';
import type { Booking } from '../api/types';
import { BookingCard } from '../components/BookingCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { errorMessage, FormError } from '../components/FormError';
import { useToast } from '../components/Toast';
import { saveFile } from '../lib/download';
import { formatDateTime, formatMoney, formatPrice } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

export function MyBookingsPage() {
  const toast = useToast();
  const { refresh: refreshWallet } = useWallet();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [ticketBusy, setTicketBusy] = useState<number | null>(null);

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

  async function downloadTicket(booking: Booking) {
    setTicketBusy(booking.id);
    try {
      saveFile(await bookingsApi.ticketPdf(booking.id), `ticket-${booking.id}.pdf`);
    } catch (caught) {
      toast.error(`Could not download the e-ticket: ${errorMessage(caught)}`);
    } finally {
      setTicketBusy(null);
    }
  }

  async function emailTicket(booking: Booking) {
    setTicketBusy(booking.id);
    try {
      const { sentTo, delivered } = await bookingsApi.emailTicket(booking.id);
      toast.success(
        delivered
          ? `E-ticket for ${booking.event.name} sent to ${sentTo}.`
          : `This demo server doesn't send real email, so the e-ticket was saved in its outbox. Use "E-ticket (PDF)" to download it.`,
      );
    } catch (caught) {
      toast.error(`Could not email the e-ticket: ${errorMessage(caught)}`);
    } finally {
      setTicketBusy(null);
    }
  }

  async function cancelBooking() {
    if (!toCancel) return;
    const { refund, refundPercent } = await bookingsApi.cancel(toCancel.id);
    const released = `${toCancel.tickets} ticket${toCancel.tickets === 1 ? ' has' : 's have'} been released`;
    const share = refundPercent < 100 ? ` (${refundPercent}%)` : '';
    toast.success(
      refund > 0
        ? `Booking cancelled. ${released} and ${formatMoney(refund)}${share} refunded to your wallet.`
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
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-900">My bookings</h1>
          <p className="mt-1 text-ink-500">Your tickets, past and upcoming.</p>
        </div>
        {!loading && bookings.length > 0 && (
          <dl className="flex gap-3">
            <div className="card px-4 py-2 text-center">
              <dt className="text-xs text-ink-500">Upcoming</dt>
              <dd className="text-lg font-extrabold text-ink-900">{active.length}</dd>
            </div>
            <div className="card px-4 py-2 text-center">
              <dt className="text-xs text-ink-500">Tickets</dt>
              <dd className="text-lg font-extrabold text-ink-900">{activeTickets}</dd>
            </div>
          </dl>
        )}
      </div>

      <FormError message={error} />

      {loading ? (
        <div className="space-y-4" aria-label="Loading bookings">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="card h-36 animate-pulse bg-paper-200" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <p className="text-4xl" aria-hidden="true">
            🎟️
          </p>
          <h2 className="mt-3 text-lg font-bold text-ink-900">No bookings yet</h2>
          <p className="mt-1 text-sm text-ink-500">When you book tickets, they will show up here.</p>
          <Link to="/" className="btn-primary mt-6">
            Browse events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              onCancel={setToCancel}
              onDownloadTicket={downloadTicket}
              onEmailTicket={emailTicket}
              busy={ticketBusy === booking.id}
            />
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
            <strong className="text-ink-900">{toCancel.event.name}</strong> on{' '}
            {formatDateTime(toCancel.event.startsAt)} ({formatPrice(toCancel.totalPrice)}) will be released.
            This can't be undone.
          </p>
          <p className="mt-3 rounded-xl bg-paper-100 px-3.5 py-2.5" data-testid="refund-preview">
            {toCancel.cancellation.refundPercent === 100 ? (
              <>
                You'll get the full <strong className="text-ink-900">{formatPrice(toCancel.cancellation.refundAmount)}</strong>{' '}
                back in your wallet.
              </>
            ) : (
              <>
                The event is less than 48 hours away, so you'll get{' '}
                <strong className="text-ink-900">
                  {toCancel.cancellation.refundPercent}% ({formatPrice(toCancel.cancellation.refundAmount)})
                </strong>{' '}
                back in your wallet.
              </>
            )}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
