import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi, eventsApi, holdsApi, walletApi } from '../api/endpoints';
import { makeBooking, makeEvent, makeHold } from '../test/fixtures';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

const rockNight = makeEvent({ name: 'Rock Night', category: 'concert', startsAt: '2099-02-01T18:30:00.000Z' });
const devConf = makeEvent({ name: 'DevConf', category: 'conference', startsAt: '2099-03-01T04:00:00.000Z' });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(regularUser);
  vi.mocked(eventsApi.list).mockResolvedValue([rockNight, devConf]);
  vi.mocked(eventsApi.search).mockResolvedValue([devConf]);
  vi.mocked(walletApi.get).mockResolvedValue({ balance: 5000, transactions: [] });
});

describe('EventsPage', () => {
  it('lists the upcoming events', async () => {
    renderApp('/', { user: regularUser });

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'DevConf' })).toBeInTheDocument();
  });

  it('shows customers the Events, My bookings and Wallet sections', async () => {
    renderApp('/', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Events',
      'My bookings',
      'Wallet',
    ]);
  });

  it('searches with the filters the user filled in', async () => {
    renderApp('/', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.type(screen.getByLabelText(/search events/i), 'conf');
    await userEvent.type(screen.getByLabelText(/max price/i), '5000');
    await userEvent.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() =>
      expect(eventsApi.search).toHaveBeenCalledWith(expect.objectContaining({ name: 'conf', maxPrice: '5000' })),
    );
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Rock Night' })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'DevConf' })).toBeInTheDocument();
  });

  it('filters by city from the city picker', async () => {
    vi.mocked(eventsApi.cities).mockResolvedValue([
      { city: 'Mumbai', events: 12 },
      { city: 'Pune', events: 3 },
    ]);
    renderApp('/', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.selectOptions(await screen.findByLabelText('City'), 'Pune');

    await waitFor(() => expect(eventsApi.search).toHaveBeenCalledWith(expect.objectContaining({ city: 'Pune' })));
    expect(screen.getByRole('option', { name: 'Mumbai (12)' })).toBeInTheDocument();
  });

  it('hides the city picker when no events have a city', async () => {
    vi.mocked(eventsApi.cities).mockResolvedValue([]);
    renderApp('/', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    expect(screen.queryByLabelText('City')).not.toBeInTheDocument();
  });

  it('filters by category straight from the category chips', async () => {
    renderApp('/', { user: regularUser });
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.click(screen.getByRole('button', { name: /conference/i }));

    await waitFor(() =>
      expect(eventsApi.search).toHaveBeenCalledWith(expect.objectContaining({ category: 'conference' })),
    );
  });

  it('says so when nothing matches', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue([]);
    renderApp('/', { user: regularUser });

    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();
  });

  it('holds the seats, takes payment and refreshes the list', async () => {
    const hold = makeHold(rockNight);
    vi.mocked(eventsApi.hold).mockResolvedValue(hold);
    vi.mocked(holdsApi.confirm).mockResolvedValue({
      booking: makeBooking({ tickets: 1, unitPrice: 1499, totalPrice: 1499 }),
      ticketEmailedTo: 'asha@example.com',
    });
    renderApp('/', { user: regularUser });
    const card = (await screen.findByRole('heading', { name: 'Rock Night' })).closest('article')!;

    await userEvent.click(within(card).getByRole('button', { name: /book/i }));
    await userEvent.click(await screen.findByRole('button', { name: /continue to payment/i }));
    await userEvent.click(await screen.findByRole('button', { name: /confirm booking/i }));

    expect(eventsApi.hold).toHaveBeenCalledWith(rockNight.id, 1, rockNight.ticketTypes[0].id);
    expect(holdsApi.confirm).toHaveBeenCalledWith(hold.id);
    expect(await screen.findByRole('status')).toHaveTextContent(/booked 1 ticket for rock night/i);
    expect(screen.getByRole('status')).toHaveTextContent(/₹1,499 paid from your wallet/i);
    expect(screen.getByRole('status')).toHaveTextContent(/e-ticket is on its way to asha@example.com/i);
    await waitFor(() => expect(eventsApi.list).toHaveBeenCalledTimes(2));
  });

  it('refreshes the wallet balance after paying for a booking', async () => {
    vi.mocked(eventsApi.hold).mockResolvedValue(makeHold(rockNight));
    vi.mocked(holdsApi.confirm).mockResolvedValue({ booking: makeBooking({ tickets: 1 }), ticketEmailedTo: null });
    renderApp('/', { user: regularUser });
    expect(await screen.findByRole('link', { name: 'Wallet balance ₹5,000' })).toBeInTheDocument();
    vi.mocked(walletApi.get).mockResolvedValue({ balance: 3501, transactions: [] });
    const card = screen.getByRole('heading', { name: 'Rock Night' }).closest('article')!;

    await userEvent.click(within(card).getByRole('button', { name: /book/i }));
    await userEvent.click(await screen.findByRole('button', { name: /continue to payment/i }));
    await userEvent.click(await screen.findByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('link', { name: 'Wallet balance ₹3,501' })).toBeInTheDocument();
  });

  it('asks the user to add money when the wallet cannot cover the tickets', async () => {
    vi.mocked(walletApi.get).mockResolvedValue({ balance: 100, transactions: [] });
    renderApp('/', { user: regularUser });
    await screen.findByRole('link', { name: 'Wallet balance ₹100' });
    const card = screen.getByRole('heading', { name: 'Rock Night' }).closest('article')!;

    await userEvent.click(within(card).getByRole('button', { name: /book/i }));

    const dialog = await screen.findByRole('dialog', { name: 'Rock Night' });
    expect(within(dialog).getByRole('button', { name: /continue to payment/i })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('link', { name: /add money/i }));
    expect(await screen.findByRole('heading', { name: /my wallet/i })).toBeInTheDocument();
  });
});
