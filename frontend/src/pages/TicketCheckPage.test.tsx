import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { authApi, ticketsApi } from '../api/endpoints';
import type { TicketCheck } from '../api/types';
import { renderApp } from '../test/render';

vi.mock('../api/endpoints');

const ticket: TicketCheck = {
  code: '42-ABCDEF0123456789ABCD',
  bookingId: 42,
  status: 'confirmed',
  holder: 'Asha P.',
  tickets: 2,
  ticketTypeName: 'Gold',
  event: {
    name: 'Sunset Sound Festival',
    venue: 'Juhu Beach Grounds',
    city: 'Mumbai',
    startsAt: '2099-02-01T13:00:00.000Z',
    endsAt: null,
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockRejectedValue(new ApiError(401, 'UNAUTHENTICATED', 'Log in'));
});

describe('TicketCheckPage', () => {
  it('shows a valid ticket without logging in', async () => {
    vi.mocked(ticketsApi.check).mockResolvedValue(ticket);
    renderApp(`/tickets/${ticket.code}`);

    expect(await screen.findByText('Valid ticket')).toBeInTheDocument();
    expect(ticketsApi.check).toHaveBeenCalledWith(ticket.code);
    expect(screen.getByRole('heading', { name: 'Sunset Sound Festival' })).toBeInTheDocument();
    expect(screen.getByText('2 x Gold tickets')).toBeInTheDocument();
    expect(screen.getByText('Asha P.')).toBeInTheDocument();
    expect(screen.getByText('Juhu Beach Grounds, Mumbai')).toBeInTheDocument();
    expect(screen.getByText(/not valid for entry/i)).toBeInTheDocument();
  });

  it('flags a cancelled ticket', async () => {
    vi.mocked(ticketsApi.check).mockResolvedValue({ ...ticket, status: 'cancelled' });
    renderApp(`/tickets/${ticket.code}`);

    expect(await screen.findByText('Cancelled ticket')).toBeInTheDocument();
    expect(screen.getByText(/no longer valid/i)).toBeInTheDocument();
  });

  it('rejects an unknown or altered code', async () => {
    vi.mocked(ticketsApi.check).mockRejectedValue(new ApiError(404, 'TICKET_NOT_FOUND', 'This is not a valid ticket'));
    renderApp('/tickets/1-FORGED');

    expect(await screen.findByText('Not a valid ticket')).toBeInTheDocument();
  });

  it('says when the check itself failed', async () => {
    vi.mocked(ticketsApi.check).mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong'));
    renderApp('/tickets/1-X');

    expect(await screen.findByText(/could not check this ticket: something went wrong/i)).toBeInTheDocument();
  });
});
