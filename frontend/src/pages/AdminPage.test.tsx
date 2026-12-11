import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { adminApi, authApi, eventsApi, walletApi } from '../api/endpoints';
import { makeEvent } from '../test/fixtures';
import { adminUser, regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

const rockNight = makeEvent({ name: 'Rock Night', code: 'ROCK-1', price: 1499, seatsAvailable: 40 });

function rowFor(name: string) {
  return screen.getByRole('cell', { name }).closest('tr')!;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(adminUser);
  vi.mocked(eventsApi.list).mockResolvedValue([rockNight]);
  vi.mocked(walletApi.get).mockResolvedValue({ balance: 0, transactions: [] });
  vi.mocked(adminApi.revenue).mockResolvedValue(revenue);
});

const customer = { id: 1, name: 'Asha Patel', email: 'asha@example.com' };
const revenue = {
  collected: 4497,
  refunded: 1499,
  balance: 2998,
  transactions: [
    {
      id: 2,
      type: 'refund' as const,
      amount: -1499,
      description: 'Refund for cancelled booking #3: Rock Night',
      bookingId: 3,
      createdAt: '2030-01-01T11:00:00.000Z',
      user: customer,
    },
    {
      id: 1,
      type: 'payment' as const,
      amount: 2998,
      description: 'Payment for 2 x Rock Night (ROCK-1)',
      bookingId: 4,
      createdAt: '2030-01-01T10:00:00.000Z',
      user: customer,
    },
  ],
};

describe('AdminPage access', () => {
  it('keeps regular users out and hides the Admin link', async () => {
    vi.mocked(authApi.me).mockResolvedValue(regularUser);
    renderApp('/admin', { user: regularUser });

    expect(await screen.findByRole('heading', { name: /find your next experience/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });
});

describe('AdminPage', () => {
  it('lists events with their code, price and seats', async () => {
    renderApp('/admin', { user: adminUser });

    expect(await screen.findByRole('heading', { name: /manage events/i })).toBeInTheDocument();
    const row = (await screen.findByRole('cell', { name: 'Rock Night' })).closest('tr')!;
    expect(within(row).getByText('ROCK-1')).toBeInTheDocument();
    expect(within(row).getByText('₹1,499')).toBeInTheDocument();
    expect(within(row).getByText('40')).toBeInTheDocument();
  });

  it('shows the money collected from bookings, refunds paid out and the net balance', async () => {
    renderApp('/admin', { user: adminUser });

    const wallet = await screen.findByRole('region', { name: /platform wallet/i });
    await waitFor(() => expect(within(wallet).getByTestId('revenue-collected')).toHaveTextContent('₹4,497'));
    expect(within(wallet).getByTestId('revenue-refunded')).toHaveTextContent('₹1,499');
    expect(within(wallet).getByTestId('revenue-balance')).toHaveTextContent('₹2,998');

    const rows = within(within(wallet).getByRole('table')).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent(/refund for cancelled booking #3/i);
    expect(rows[0]).toHaveTextContent('Asha Patel');
    expect(rows[0]).toHaveTextContent('−₹1,499');
    expect(rows[1]).toHaveTextContent('+₹2,998');
  });

  it('says when no payments have come in yet', async () => {
    vi.mocked(adminApi.revenue).mockResolvedValue({ collected: 0, refunded: 0, balance: 0, transactions: [] });
    renderApp('/admin', { user: adminUser });

    const wallet = await screen.findByRole('region', { name: /platform wallet/i });
    expect(await within(wallet).findByText(/no payments yet/i)).toBeInTheDocument();
  });

  it('creates an event from the form', async () => {
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(screen.getByRole('button', { name: /new event/i }));
    const dialog = await screen.findByRole('dialog', { name: /new event/i });
    await userEvent.type(within(dialog).getByLabelText(/event code/i), 'JAZZ-30');
    await userEvent.type(within(dialog).getByLabelText(/^name/i), 'Jazz Evening');
    await userEvent.type(within(dialog).getByLabelText(/venue/i), 'NCPA, Mumbai');
    await userEvent.selectOptions(within(dialog).getByLabelText(/category/i), 'concert');
    await userEvent.type(within(dialog).getByLabelText(/date and time/i), '2099-05-01T19:30');
    await userEvent.type(within(dialog).getByLabelText(/ticket price/i), '999.50');
    await userEvent.type(within(dialog).getByLabelText(/seats/i), '120');
    await userEvent.click(within(dialog).getByRole('button', { name: /create event/i }));

    await waitFor(() =>
      expect(eventsApi.create).toHaveBeenCalledWith({
        code: 'JAZZ-30',
        name: 'Jazz Evening',
        venue: 'NCPA, Mumbai',
        category: 'concert',
        startsAt: new Date('2099-05-01T19:30').toISOString(),
        price: 999.5,
        seatsAvailable: 120,
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/created/i);
  });

  it('shows the server error when the event code is already taken', async () => {
    vi.mocked(eventsApi.create).mockRejectedValue(
      new ApiError(409, 'EVENT_CODE_TAKEN', 'An event with code "ROCK-1" already exists'),
    );
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(screen.getByRole('button', { name: /new event/i }));
    const dialog = await screen.findByRole('dialog', { name: /new event/i });
    await userEvent.type(within(dialog).getByLabelText(/event code/i), 'ROCK-1');
    await userEvent.type(within(dialog).getByLabelText(/^name/i), 'Copy');
    await userEvent.type(within(dialog).getByLabelText(/venue/i), 'Somewhere');
    await userEvent.type(within(dialog).getByLabelText(/date and time/i), '2099-05-01T19:30');
    await userEvent.type(within(dialog).getByLabelText(/ticket price/i), '100');
    await userEvent.type(within(dialog).getByLabelText(/seats/i), '10');
    await userEvent.click(within(dialog).getByRole('button', { name: /create event/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already exists');
  });

  it('edits an event without sending the seat count', async () => {
    vi.mocked(eventsApi.update).mockResolvedValue({ ...rockNight, name: 'Rock Night II' });
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(within(rowFor('Rock Night')).getByRole('button', { name: /edit/i }));
    const dialog = await screen.findByRole('dialog', { name: /edit event/i });
    const name = within(dialog).getByLabelText(/^name/i);
    expect(name).toHaveValue('Rock Night');
    await userEvent.clear(name);
    await userEvent.type(name, 'Rock Night II');
    await userEvent.click(within(dialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(eventsApi.update).toHaveBeenCalled());
    const [id, changes] = vi.mocked(eventsApi.update).mock.calls[0];
    expect(id).toBe(rockNight.id);
    expect(changes).toMatchObject({ name: 'Rock Night II', code: 'ROCK-1' });
    expect(changes).not.toHaveProperty('seatsAvailable');
  });

  it('adds seats to an event', async () => {
    vi.mocked(eventsApi.addSeats).mockResolvedValue({ ...rockNight, seatsAvailable: 90 });
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(within(rowFor('Rock Night')).getByRole('button', { name: /add seats/i }));
    const dialog = await screen.findByRole('dialog', { name: /add seats/i });
    await userEvent.type(within(dialog).getByLabelText(/seats to add/i), '50');
    await userEvent.click(within(dialog).getByRole('button', { name: /^add seats$/i }));

    await waitFor(() => expect(eventsApi.addSeats).toHaveBeenCalledWith(rockNight.id, 50));
  });

  it('deletes an event after confirmation', async () => {
    vi.mocked(eventsApi.remove).mockResolvedValue(undefined);
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(within(rowFor('Rock Night')).getByRole('button', { name: /delete/i }));
    const dialog = await screen.findByRole('dialog', { name: /delete this event/i });
    await userEvent.click(within(dialog).getByRole('button', { name: /yes, delete/i }));

    await waitFor(() => expect(eventsApi.remove).toHaveBeenCalledWith(rockNight.id));
    await waitFor(() => expect(eventsApi.list).toHaveBeenCalledTimes(2));
    // Deleting an event refunds its bookings, so the revenue figures are reloaded too.
    await waitFor(() => expect(adminApi.revenue).toHaveBeenCalledTimes(2));
  });
});
