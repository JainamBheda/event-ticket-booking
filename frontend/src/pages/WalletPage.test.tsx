import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { authApi, bookingsApi, walletApi } from '../api/endpoints';
import { makeWalletTransaction } from '../test/fixtures';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

const topUp = makeWalletTransaction({ type: 'top_up', amount: 2000, balanceAfter: 2000 });
const payment = makeWalletTransaction({
  type: 'payment',
  amount: -1499,
  balanceAfter: 501,
  description: 'Payment for 1 x Rock Night (ROCK-1)',
  bookingId: 7,
  createdAt: '2030-01-01T10:00:00.000Z',
});

async function renderWallet() {
  renderApp('/wallet', { user: regularUser });
  await waitFor(() => expect(screen.getByTestId('wallet-balance')).toHaveTextContent('₹501'));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.me).mockResolvedValue(regularUser);
  vi.mocked(walletApi.get).mockResolvedValue({ balance: 501, transactions: [payment, topUp] });
});

describe('WalletPage', () => {
  it('shows the balance, says the money is for demo only, and lists the history', async () => {
    await renderWallet();

    expect(screen.getByRole('heading', { name: /my wallet/i })).toBeInTheDocument();
    expect(screen.getByText(/demo money/i)).toBeInTheDocument();
    const items = within(screen.getByRole('list', { name: /transactions/i })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(/payment for 1 x rock night/i);
    expect(items[0]).toHaveTextContent('−₹1,499');
    expect(items[1]).toHaveTextContent(/added money to wallet/i);
    expect(items[1]).toHaveTextContent('+₹2,000');
  });

  it('says when there are no transactions yet', async () => {
    vi.mocked(walletApi.get).mockResolvedValue({ balance: 0, transactions: [] });
    renderApp('/wallet', { user: regularUser });

    expect(await screen.findByText(/no transactions yet/i)).toBeInTheDocument();
    expect(screen.getByTestId('wallet-balance')).toHaveTextContent('₹0');
  });

  it.each([
    ['₹2,000', 2000],
    ['₹5,000', 5000],
    ['₹10,000', 10000],
  ])('adds %s with one click', async (label, amount) => {
    vi.mocked(walletApi.topUp).mockResolvedValue({
      balance: 501 + amount,
      transaction: makeWalletTransaction({ amount, balanceAfter: 501 + amount }),
    });
    await renderWallet();

    await userEvent.click(screen.getByRole('button', { name: `Add ${label}` }));

    expect(walletApi.topUp).toHaveBeenCalledWith(amount);
    expect(await screen.findByRole('status')).toHaveTextContent(`${label} added to your wallet`);
    expect(screen.getByTestId('wallet-balance')).toHaveTextContent(
      `₹${(501 + amount).toLocaleString('en-IN')}`,
    );
    expect(within(screen.getByRole('list', { name: /transactions/i })).getAllByRole('listitem')).toHaveLength(3);
  });

  it('adds a custom amount', async () => {
    vi.mocked(walletApi.topUp).mockResolvedValue({
      balance: 1251.5,
      transaction: makeWalletTransaction({ amount: 750.5, balanceAfter: 1251.5 }),
    });
    await renderWallet();

    await userEvent.type(screen.getByLabelText(/other amount/i), '750.50');
    await userEvent.click(screen.getByRole('button', { name: /^add money$/i }));

    expect(walletApi.topUp).toHaveBeenCalledWith(750.5);
    await waitFor(() => expect(screen.getByTestId('wallet-balance')).toHaveTextContent('₹1,251.50'));
    expect(screen.getByLabelText(/other amount/i)).toHaveValue(null);
  });

  it.each([
    ['0', /greater than ₹0/i],
    ['200000', /at most ₹1,00,000/i],
    ['10.555', /two decimal places/i],
  ])('rejects a custom amount of %s without calling the API', async (typed, message) => {
    await renderWallet();

    await userEvent.type(screen.getByLabelText(/other amount/i), typed);
    await userEvent.click(screen.getByRole('button', { name: /^add money$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(walletApi.topUp).not.toHaveBeenCalled();
  });

  it('shows the server error if adding money fails', async () => {
    vi.mocked(walletApi.topUp).mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', 'Amount is too large'));
    await renderWallet();

    await userEvent.click(screen.getByRole('button', { name: 'Add ₹2,000' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Amount is too large');
    expect(screen.getByTestId('wallet-balance')).toHaveTextContent('₹501');
  });

  it('is reachable from the balance shown in the header', async () => {
    vi.mocked(bookingsApi.mine).mockResolvedValue([]);
    renderApp('/bookings', { user: regularUser });

    await userEvent.click(await screen.findByRole('link', { name: 'Wallet balance ₹501' }));

    expect(await screen.findByRole('heading', { name: /my wallet/i })).toBeInTheDocument();
  });
});
