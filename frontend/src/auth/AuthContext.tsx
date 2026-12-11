import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setUnauthorizedHandler, tokenStorage } from '../api/client';
import { authApi } from '../api/endpoints';
import type { AuthResponse, User } from '../api/types';

export const USER_STORAGE_KEY = 'ticketnest.user';

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): User | null {
  if (!tokenStorage.get()) return null;
  try {
    return JSON.parse(localStorage.getItem(USER_STORAGE_KEY) ?? 'null') as User | null;
  } catch {
    return null;
  }
}

/**
 * Holds the logged-in user. The token and profile are kept in localStorage so a refresh
 * keeps you logged in; the profile is re-checked with the API on start-up.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(readStoredUser);

  const logout = useCallback(() => {
    tokenStorage.clear();
    localStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
  }, []);

  const startSession = useCallback((response: AuthResponse) => {
    tokenStorage.set(response.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.user));
    setUser(response.user);
    return response.user;
  }, []);

  // An expired or revoked token anywhere in the app ends the session.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(undefined);
  }, [logout]);

  // Refresh the stored profile (e.g. a role change) once on start-up.
  useEffect(() => {
    if (!tokenStorage.get()) return;
    authApi
      .me()
      .then((fresh) => {
        if (!fresh) return;
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch(() => {
        // A 401 is handled by the unauthorized handler; other errors keep the cached profile.
      });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAdmin: user?.role === 'admin',
      login: async (email, password) => startSession(await authApi.login({ email, password })),
      register: async (name, email, password) =>
        startSession(await authApi.register({ name, email, password })),
      logout,
    }),
    [user, logout, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
