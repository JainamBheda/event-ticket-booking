import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminApi, authApi, eventsApi, walletApi } from '../api/endpoints';
import { makeRevenue } from '../test/fixtures';
import { adminUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(adminUser);
  vi.mocked(eventsApi.list).mockResolvedValue([]);
  vi.mocked(adminApi.revenue).mockResolvedValue(makeRevenue());
});

describe('Wallet page for admins (platform wallet)', () => {
  it('shows the money customers paid, the refunds and the net balance', async () => {
    renderApp('/wallet', { user: adminUser });

    expect(await screen.findByRole('heading', { level: 1, name: /platform wallet/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('revenue-collected')).toHaveTextContent('₹4,497'));
    expect(screen.getByTestId('revenue-refunded')).toHaveTextContent('₹1,499');
    expect(screen.getByTestId('revenue-balance')).toHaveTextContent('₹2,998');

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent(/refund for cancelled booking #3/i);
    expect(rows[0]).toHaveTextContent('Asha Patel');
    expect(rows[0]).toHaveTextContent('−₹1,499');
    expect(rows[1]).toHaveTextContent(/payment for 2 x rock night/i);
    expect(rows[1]).toHaveTextContent('+₹2,998');
  });

  it('says when no payments have come in yet', async () => {
    vi.mocked(adminApi.revenue).mockResolvedValue(
      makeRevenue({ collected: 0, refunded: 0, balance: 0, transactions: [] }),
    );
    renderApp('/wallet', { user: adminUser });

    expect(await screen.findByText(/no payments yet/i)).toBeInTheDocument();
  });

  it('does not offer admins a personal wallet to top up', async () => {
    renderApp('/wallet', { user: adminUser });
    await waitFor(() => expect(screen.getByTestId('revenue-balance')).toHaveTextContent('₹2,998'));

    expect(screen.queryByRole('button', { name: /add ₹2,000/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /my wallet/i })).not.toBeInTheDocument();
    expect(walletApi.get).not.toHaveBeenCalled();
  });

  it('shows the platform balance in the header and opens it from the Wallet link', async () => {
    renderApp('/admin', { user: adminUser });

    expect(await screen.findByRole('link', { name: 'Platform wallet balance ₹2,998' })).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Wallet' }));

    expect(await screen.findByRole('heading', { level: 1, name: /platform wallet/i })).toBeInTheDocument();
  });

  it('reloads the figures every time it is opened', async () => {
    renderApp('/wallet', { user: adminUser });
    await waitFor(() => expect(screen.getByTestId('revenue-balance')).toHaveTextContent('₹2,998'));
    vi.mocked(adminApi.revenue).mockResolvedValue(makeRevenue({ balance: 5000 }));

    await userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Admin' }));
    await screen.findByRole('heading', { name: /manage events/i });
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Wallet' }));

    await waitFor(() => expect(screen.getByTestId('revenue-balance')).toHaveTextContent('₹5,000'));
  });
});
