import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi, bookingsApi, walletApi } from '../api/endpoints';
import { saveFile } from '../lib/download';
import { makeBooking } from '../test/fixtures';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');
vi.mock('../lib/download');

const upcoming = makeBooking({ tickets: 2, totalPrice: 2998, canCancel: true });
upcoming.event.name = 'Rock Night';
const cancelled = makeBooking({ status: 'cancelled', cancelledAt: '2030-01-02T00:00:00.000Z', canCancel: false });
cancelled.event.name = 'Old Play';
const started = makeBooking({ canCancel: false, cancellation: { refundPercent: 0, refundAmount: 0, fullRefundUntil: '2019-12-30T10:00:00.000Z', closesAt: '2020-01-01T08:00:00.000Z' } });
started.event.name = 'Started Match';
started.event.startsAt = '2020-01-01T10:00:00.000Z';

function cardFor(name: string) {
  return screen.getByRole('heading', { name }).closest('article')!;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(regularUser);
  vi.mocked(bookingsApi.mine).mockResolvedValue([upcoming, cancelled, started]);
  vi.mocked(walletApi.get).mockResolvedValue({ balance: 1000, transactions: [] });
});

describe('MyBookingsPage', () => {
  it("lists the user's bookings with tickets, total and status", async () => {
    renderApp('/bookings', { user: regularUser });

    const card = (await screen.findByRole('heading', { name: 'Rock Night' })).closest('article')!;
    expect(within(card).getByText(/2 tickets/i)).toBeInTheDocument();
    expect(within(card).getByText('₹2,998')).toBeInTheDocument();
    expect(within(card).getByText(/confirmed/i)).toBeInTheDocument();
    expect(within(cardFor('Old Play')).getByText(/cancelled/i)).toBeInTheDocument();
  });

  it('offers Cancel only on bookings that can still be cancelled', async () => {
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    expect(within(cardFor('Rock Night')).getByRole('button', { name: /cancel/i })).toBeEnabled();
    expect(within(cardFor('Old Play')).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(within(cardFor('Started Match')).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('cancels a booking after confirmation and refreshes the list', async () => {
    vi.mocked(bookingsApi.cancel).mockResolvedValue({
      booking: { ...upcoming, status: 'cancelled', canCancel: false },
      refund: 2998,
      refundPercent: 100,
    });
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(within(cardFor('Rock Night')).getByRole('button', { name: /cancel/i }));
    const dialog = await screen.findByRole('dialog', { name: /cancel this booking/i });
    await userEvent.click(within(dialog).getByRole('button', { name: /yes, cancel/i }));

    expect(bookingsApi.cancel).toHaveBeenCalledWith(upcoming.id);
    expect(await screen.findByRole('status')).toHaveTextContent(/booking cancelled/i);
    expect(screen.getByRole('status')).toHaveTextContent(/₹2,998 refunded to your wallet/i);
    await waitFor(() => expect(bookingsApi.mine).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(walletApi.get).toHaveBeenCalledTimes(2));
  });

  it('shows the refund up front, and a partial refund within 48 hours of the event', async () => {
    const soon = makeBooking({
      totalPrice: 3000,
      cancellation: { refundPercent: 50, refundAmount: 1500, fullRefundUntil: '2030-01-01T00:00:00.000Z', closesAt: '2099-02-01T16:30:00.000Z' },
    });
    soon.event.name = 'Tomorrow Gig';
    vi.mocked(bookingsApi.mine).mockResolvedValue([upcoming, soon]);
    vi.mocked(bookingsApi.cancel).mockResolvedValue({
      booking: { ...soon, status: 'cancelled', canCancel: false },
      refund: 1500,
      refundPercent: 50,
    });
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Tomorrow Gig' });

    expect(within(cardFor('Rock Night')).getByText(/full refund if cancelled before/i)).toBeInTheDocument();
    expect(within(cardFor('Tomorrow Gig')).getByText(/50% refund \(₹1,500\)/i)).toBeInTheDocument();
    await userEvent.click(within(cardFor('Tomorrow Gig')).getByRole('button', { name: /cancel/i }));
    const dialog = await screen.findByRole('dialog', { name: /cancel this booking/i });
    expect(within(dialog).getByTestId('refund-preview')).toHaveTextContent(/50% \(₹1,500\) back in your wallet/i);
    await userEvent.click(within(dialog).getByRole('button', { name: /yes, cancel/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/₹1,500 \(50%\) refunded/i);
  });

  it('says when cancelling has closed shortly before the event', async () => {
    const closing = makeBooking({
      canCancel: false,
      cancellation: { refundPercent: 0, refundAmount: 0, fullRefundUntil: '2030-01-01T00:00:00.000Z', closesAt: '2030-01-02T00:00:00.000Z' },
    });
    closing.event.name = 'Tonight Show';
    vi.mocked(bookingsApi.mine).mockResolvedValue([closing]);
    renderApp('/bookings', { user: regularUser });

    const card = cardFor((await screen.findByRole('heading', { name: 'Tonight Show' })).textContent!);
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();
    expect(within(card).getByText(/cancellation closed/i)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('downloads the e-ticket of a confirmed booking as a PDF', async () => {
    const pdf = new Blob(['%PDF-1.3'], { type: 'application/pdf' });
    vi.mocked(bookingsApi.ticketPdf).mockResolvedValue(pdf);
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(within(cardFor('Rock Night')).getByRole('button', { name: /download e-ticket/i }));

    expect(bookingsApi.ticketPdf).toHaveBeenCalledWith(upcoming.id);
    await waitFor(() => expect(saveFile).toHaveBeenCalledWith(pdf, `ticket-${upcoming.id}.pdf`));
    expect(within(cardFor('Old Play')).queryByRole('button', { name: /e-ticket/i })).not.toBeInTheDocument();
  });

  it('emails the e-ticket and says where it went', async () => {
    vi.mocked(bookingsApi.emailTicket).mockResolvedValue({ sentTo: 'asha@example.com', delivered: true });
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(within(cardFor('Rock Night')).getByRole('button', { name: /email e-ticket/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/sent to asha@example.com/i);
  });

  it('explains when the server only keeps emails locally', async () => {
    vi.mocked(bookingsApi.emailTicket).mockResolvedValue({ sentTo: 'asha@example.com', delivered: false });
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(within(cardFor('Rock Night')).getByRole('button', { name: /email e-ticket/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/doesn't send real email/i);
  });

  it('does not promise a refund when nothing was paid', async () => {
    vi.mocked(bookingsApi.cancel).mockResolvedValue({
      booking: { ...upcoming, status: 'cancelled', canCancel: false },
      refund: 0,
      refundPercent: 100,
    });
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(within(cardFor('Rock Night')).getByRole('button', { name: /cancel/i }));
    const dialog = await screen.findByRole('dialog', { name: /cancel this booking/i });
    await userEvent.click(within(dialog).getByRole('button', { name: /yes, cancel/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/booking cancelled/i);
    expect(screen.getByRole('status')).not.toHaveTextContent(/refunded/i);
  });

  it('keeps the booking when the user backs out of the confirmation', async () => {
    renderApp('/bookings', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(within(cardFor('Rock Night')).getByRole('button', { name: /cancel/i }));
    await userEvent.click(await screen.findByRole('button', { name: /keep booking/i }));

    expect(bookingsApi.cancel).not.toHaveBeenCalled();
  });

  it('invites the user to browse events when they have no bookings', async () => {
    vi.mocked(bookingsApi.mine).mockResolvedValue([]);
    renderApp('/bookings', { user: regularUser });

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse events/i })).toHaveAttribute('href', '/');
  });
});
