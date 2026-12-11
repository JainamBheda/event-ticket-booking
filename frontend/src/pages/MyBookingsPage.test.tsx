import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi, bookingsApi, walletApi } from '../api/endpoints';
import { makeBooking } from '../test/fixtures';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

const upcoming = makeBooking({ tickets: 2, totalPrice: 2998, canCancel: true });
upcoming.event.name = 'Rock Night';
const cancelled = makeBooking({ status: 'cancelled', cancelledAt: '2030-01-02T00:00:00.000Z', canCancel: false });
cancelled.event.name = 'Old Play';
const started = makeBooking({ canCancel: false });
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

  it('does not promise a refund when nothing was paid', async () => {
    vi.mocked(bookingsApi.cancel).mockResolvedValue({
      booking: { ...upcoming, status: 'cancelled', canCancel: false },
      refund: 0,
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
