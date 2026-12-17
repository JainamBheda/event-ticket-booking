import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { adminApi, authApi, eventsApi, walletApi } from '../api/endpoints';
import { makeEvent, makeRevenue } from '../test/fixtures';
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
  vi.mocked(adminApi.revenue).mockResolvedValue(makeRevenue());
});

describe('AdminPage access', () => {
  it('keeps regular users out and hides the Admin link', async () => {
    vi.mocked(authApi.me).mockResolvedValue(regularUser);
    renderApp('/admin', { user: regularUser });

    expect(await screen.findByRole('heading', { name: /find your next experience/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows admins only the Admin and Wallet sections', async () => {
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('heading', { name: /manage events/i });

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Admin', 'Wallet']);
  });

  it.each(['/', '/bookings'])('sends admins from the customer page %s to the admin page', async (route) => {
    renderApp(route, { user: adminUser });

    expect(await screen.findByRole('heading', { name: /manage events/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /find your next experience|my bookings/i })).not.toBeInTheDocument();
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
    expect(within(dialog).getByLabelText(/ticket type 1 name/i)).toHaveValue('General');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 1 price/i), '999.50');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 1 seats/i), '120');
    await userEvent.click(within(dialog).getByRole('button', { name: /create event/i }));

    await waitFor(() =>
      expect(eventsApi.create).toHaveBeenCalledWith({
        code: 'JAZZ-30',
        name: 'Jazz Evening',
        venue: 'NCPA, Mumbai',
        category: 'concert',
        startsAt: new Date('2099-05-01T19:30').toISOString(),
        ticketTypes: [{ name: 'General', price: 999.5, seatsAvailable: 120 }],
        endsAt: null,
        city: null,
        imageUrl: null,
        description: null,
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
    await userEvent.type(within(dialog).getByLabelText(/ticket type 1 price/i), '100');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 1 seats/i), '10');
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
    expect(changes).toMatchObject({
      name: 'Rock Night II',
      code: 'ROCK-1',
      ticketTypes: [{ id: rockNight.ticketTypes[0].id, name: 'General', price: rockNight.price }],
    });
    expect(changes).not.toHaveProperty('seatsAvailable');
    expect(changes?.ticketTypes?.[0]).not.toHaveProperty('seatsAvailable');
  });

  it('creates an event with several ticket types', async () => {
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(screen.getByRole('button', { name: /new event/i }));
    const dialog = await screen.findByRole('dialog', { name: /new event/i });
    await userEvent.type(within(dialog).getByLabelText(/event code/i), 'GIG-1');
    await userEvent.type(within(dialog).getByLabelText(/^name/i), 'Gig');
    await userEvent.type(within(dialog).getByLabelText(/venue/i), 'Hall');
    await userEvent.type(within(dialog).getByLabelText(/date and time/i), '2099-05-01T19:30');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 1 price/i), '500');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 1 seats/i), '100');
    await userEvent.click(within(dialog).getByRole('button', { name: /add ticket type/i }));
    await userEvent.type(within(dialog).getByLabelText(/ticket type 2 name/i), 'general');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 2 price/i), '2000');
    await userEvent.type(within(dialog).getByLabelText(/ticket type 2 seats/i), '20');
    await userEvent.click(within(dialog).getByRole('button', { name: /create event/i }));

    expect(await within(dialog).findByText('Use a different name')).toBeInTheDocument();
    expect(eventsApi.create).not.toHaveBeenCalled();

    await userEvent.clear(within(dialog).getByLabelText(/ticket type 2 name/i));
    await userEvent.type(within(dialog).getByLabelText(/ticket type 2 name/i), 'VIP');
    await userEvent.click(within(dialog).getByRole('button', { name: /create event/i }));

    await waitFor(() =>
      expect(eventsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ticketTypes: [
            { name: 'General', price: 500, seatsAvailable: 100 },
            { name: 'VIP', price: 2000, seatsAvailable: 20 },
          ],
        }),
      ),
    );
  });

  it('adds seats to the chosen ticket type', async () => {
    const tiered = makeEvent({
      name: 'Tiered Gig',
      ticketTypes: [
        { id: 71, name: 'General', price: 500, seatsAvailable: 10 },
        { id: 72, name: 'VIP', price: 2000, seatsAvailable: 2 },
      ],
    });
    vi.mocked(eventsApi.list).mockResolvedValue([tiered]);
    vi.mocked(eventsApi.addSeats).mockResolvedValue(tiered);
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Tiered Gig' });

    await userEvent.click(within(rowFor('Tiered Gig')).getByRole('button', { name: /add seats/i }));
    const dialog = await screen.findByRole('dialog', { name: /add seats/i });
    await userEvent.selectOptions(within(dialog).getByLabelText(/ticket type/i), '72');
    await userEvent.type(within(dialog).getByLabelText(/seats to add/i), '5');
    await userEvent.click(within(dialog).getByRole('button', { name: /^add seats$/i }));

    await waitFor(() => expect(eventsApi.addSeats).toHaveBeenCalledWith(tiered.id, 5, 72));
  });

  it('adds seats to an event', async () => {
    vi.mocked(eventsApi.addSeats).mockResolvedValue({ ...rockNight, seatsAvailable: 90 });
    renderApp('/admin', { user: adminUser });
    await screen.findByRole('cell', { name: 'Rock Night' });

    await userEvent.click(within(rowFor('Rock Night')).getByRole('button', { name: /add seats/i }));
    const dialog = await screen.findByRole('dialog', { name: /add seats/i });
    await userEvent.type(within(dialog).getByLabelText(/seats to add/i), '50');
    await userEvent.click(within(dialog).getByRole('button', { name: /^add seats$/i }));

    await waitFor(() => expect(eventsApi.addSeats).toHaveBeenCalledWith(rockNight.id, 50, rockNight.ticketTypes[0].id));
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
    // Deleting an event refunds its bookings, so the platform balance in the header is reloaded too.
    await waitFor(() => expect(adminApi.revenue).toHaveBeenCalledTimes(2));
  });
});
