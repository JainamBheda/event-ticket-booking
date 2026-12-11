import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, tokenStorage } from '../api/client';
import { authApi, bookingsApi, eventsApi, walletApi } from '../api/endpoints';
import { regularUser, renderApp } from '../test/render';

vi.mock('../api/endpoints');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(eventsApi.list).mockResolvedValue([]);
  vi.mocked(eventsApi.search).mockResolvedValue([]);
  vi.mocked(bookingsApi.mine).mockResolvedValue([]);
  vi.mocked(authApi.me).mockResolvedValue(regularUser);
  vi.mocked(walletApi.get).mockResolvedValue({ balance: 0, transactions: [] });
});

describe('route protection', () => {
  it('sends visitors who are not logged in to the login page', async () => {
    renderApp('/');

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });
});

describe('login page', () => {
  it('logs the user in, stores the token and leaves the login page', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ token: 'jwt-123', user: regularUser });
    renderApp('/login');

    await userEvent.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'secret-pass-1');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(authApi.login).toHaveBeenCalledWith({ email: 'asha@example.com', password: 'secret-pass-1' });
    await waitFor(() => expect(screen.queryByRole('heading', { name: /welcome back/i })).not.toBeInTheDocument());
    expect(tokenStorage.get()).toBe('jwt-123');
  });

  it('shows the error from the server when login fails', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    );
    renderApp('/login');

    await userEvent.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(tokenStorage.get()).toBeNull();
  });
});

describe('register page', () => {
  it('checks the password length before calling the API', async () => {
    renderApp('/register');

    await userEvent.type(screen.getByLabelText(/full name/i), 'Asha Patel');
    await userEvent.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'short');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it('creates the account and logs the user in', async () => {
    vi.mocked(authApi.register).mockResolvedValue({ token: 'jwt-new', user: regularUser });
    renderApp('/register');

    await userEvent.type(screen.getByLabelText(/full name/i), 'Asha Patel');
    await userEvent.type(screen.getByLabelText(/email/i), 'asha@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'secret-pass-1');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(authApi.register).toHaveBeenCalledWith({
      name: 'Asha Patel',
      email: 'asha@example.com',
      password: 'secret-pass-1',
    });
    await waitFor(() => expect(tokenStorage.get()).toBe('jwt-new'));
  });
});

describe('logging out', () => {
  it('clears the session and returns to the login page', async () => {
    renderApp('/', { user: regularUser });

    await userEvent.click(await screen.findByRole('button', { name: /log out/i }));

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    expect(tokenStorage.get()).toBeNull();
  });
});
