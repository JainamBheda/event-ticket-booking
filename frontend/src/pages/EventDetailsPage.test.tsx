import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { authApi, eventsApi, holdsApi, walletApi } from '../api/endpoints';
import { makeBooking, makeEvent, makeHold } from '../test/fixtures';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

const concert = makeEvent({
  id: 42,
  name: 'Satinder Sartaaj Live',
  venue: 'MMRDA Grounds',
  city: 'Mumbai',
  startsAt: '2099-01-17T13:30:00.000Z',
  endsAt: '2099-01-17T16:30:00.000Z',
  price: 1500,
  seatsAvailable: 120,
  imageUrl: 'https://cdn.example/poster.jpg',
  description: 'An evening of Sufi music and poetry.',
  source: { name: 'District', url: 'https://www.district.in/events/sartaaj-buy-tickets' },
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(regularUser);
  vi.mocked(eventsApi.get).mockResolvedValue(concert);
  vi.mocked(walletApi.get).mockResolvedValue({ balance: 5000, transactions: [] });
});

describe('EventDetailsPage', () => {
  it('shows the poster, schedule, venue with a map link and the description', async () => {
    renderApp('/events/42', { user: regularUser });

    expect(await screen.findByRole('heading', { level: 1, name: 'Satinder Sartaaj Live' })).toBeInTheDocument();
    expect(eventsApi.get).toHaveBeenCalledWith(42);
    expect(screen.getByRole('img', { name: 'Poster for Satinder Sartaaj Live' })).toBeInTheDocument();
    expect(screen.getByText('MMRDA Grounds, Mumbai')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open in google maps/i })).toHaveAttribute(
      'href',
      expect.stringContaining('query=MMRDA%20Grounds%2C%20Mumbai'),
    );
    expect(screen.getByText('An evening of Sufi music and poetry.')).toBeInTheDocument();
    expect(screen.getByText('₹1,500')).toBeInTheDocument();
  });

  it('credits the listing an imported event came from and says bookings are a demo', async () => {
    renderApp('/events/42', { user: regularUser });

    const credit = await screen.findByText(/real upcoming event/i);
    expect(within(credit).getByRole('link', { name: /district/i })).toHaveAttribute(
      'href',
      'https://www.district.in/events/sartaaj-buy-tickets',
    );
    expect(credit).toHaveTextContent(/demo money/i);
  });

  it('books tickets from the event page', async () => {
    vi.mocked(eventsApi.hold).mockResolvedValue(makeHold(concert, { tickets: 2 }));
    vi.mocked(holdsApi.confirm).mockResolvedValue({
      booking: makeBooking({ tickets: 2, totalPrice: 3000 }),
      ticketEmailedTo: null,
    });
    renderApp('/events/42', { user: regularUser });

    await userEvent.click(await screen.findByRole('button', { name: /book tickets/i }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /add a ticket/i }));
    await userEvent.click(within(dialog).getByRole('button', { name: /continue to payment/i }));
    await userEvent.click(await within(dialog).findByRole('button', { name: /pay/i }));

    await waitFor(() => expect(holdsApi.confirm).toHaveBeenCalled());
    expect(eventsApi.hold).toHaveBeenCalledWith(42, 2, expect.any(Number));
    expect(await screen.findByRole('status')).toHaveTextContent(/booked 2 tickets/i);
    expect(screen.getByRole('status')).toHaveTextContent(/download your e-ticket from my bookings/i);
    await waitFor(() => expect(eventsApi.get).toHaveBeenCalledTimes(2));
  });

  it('says when the event does not exist', async () => {
    vi.mocked(eventsApi.get).mockRejectedValue(new ApiError(404, 'EVENT_NOT_FOUND', 'Event not found'));
    renderApp('/events/999', { user: regularUser });

    expect(await screen.findByText('Event not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /all events/i })).toHaveAttribute('href', '/');
  });

  it('is reachable from the event card', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue([concert]);
    renderApp('/', { user: regularUser });

    await userEvent.click(await screen.findByRole('link', { name: 'Satinder Sartaaj Live' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Satinder Sartaaj Live' })).toBeInTheDocument();
  });
});
