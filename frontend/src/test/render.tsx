import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { tokenStorage } from '../api/client';
import type { User } from '../api/types';
import { App } from '../App';
import { USER_STORAGE_KEY } from '../auth/AuthContext';

export const regularUser: User = { id: 1, name: 'Asha Patel', email: 'asha@example.com', role: 'user' };
export const adminUser: User = { id: 2, name: 'Admin', email: 'admin@example.com', role: 'admin' };

/** Renders the whole app at `route`, optionally already logged in as `user`. */
export function renderApp(route: string, { user }: { user?: User } = {}) {
  if (user) {
    tokenStorage.set('test-token');
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
}
