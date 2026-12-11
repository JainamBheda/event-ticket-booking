import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi, eventsApi } from '../api/endpoints';
import { makeBooking, makeEvent } from '../test/fixtures';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

const rockNight = makeEvent({ name: 'Rock Night', category: 'concert', startsAt: '2099-02-01T18:30:00.000Z' });
const devConf = makeEvent({ name: 'DevConf', category: 'conference', startsAt: '2099-03-01T04:00:00.000Z' });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(regularUser);
  vi.mocked(eventsApi.list).mockResolvedValue([rockNight, devConf]);
  vi.mocked(eventsApi.search).mockResolvedValue([devConf]);
});

describe('EventsPage', () => {
  it('lists the upcoming events', async () => {
    renderApp('/', { user: regularUser });

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'DevConf' })).toBeInTheDocument();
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

  it('books tickets and refreshes the list', async () => {
    vi.mocked(eventsApi.book).mockResolvedValue(makeBooking({ tickets: 1 }));
    renderApp('/', { user: regularUser });
    const card = (await screen.findByRole('heading', { name: 'Rock Night' })).closest('article')!;

    await userEvent.click(within(card).getByRole('button', { name: /book/i }));
    await userEvent.click(await screen.findByRole('button', { name: /confirm booking/i }));

    expect(eventsApi.book).toHaveBeenCalledWith(rockNight.id, 1);
    expect(await screen.findByRole('status')).toHaveTextContent(/booked 1 ticket for rock night/i);
    await waitFor(() => expect(eventsApi.list).toHaveBeenCalledTimes(2));
  });
});
