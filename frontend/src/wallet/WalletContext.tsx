import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { walletApi } from '../api/endpoints';
import type { TopUpResponse, Wallet } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../components/FormError';

interface WalletContextValue {
  /** The logged-in user's wallet; null until it has loaded (and when logged out). */
  wallet: Wallet | null;
  /** Shortcut for wallet.balance, or null while unknown. */
  balance: number | null;
  loading: boolean;
  error: string | null;
  /** Re-reads the wallet, e.g. after a booking was paid for or refunded. */
  refresh: () => Promise<void>;
  /** Adds demo money; rejects with the API error if the amount is refused. */
  topUp: (amount: number) => Promise<TopUpResponse>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

/**
 * Keeps the logged-in user's demo wallet in one place, so the header balance, the wallet
 * page and the booking dialog always agree. Reloads whenever a different user logs in.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the newest request may update state, so a slow, stale response can't win.
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    setLoading(true);
    try {
      const fresh = await walletApi.get();
      if (request === latestRequest.current) {
        setWallet(fresh);
        setError(null);
      }
    } catch (caught) {
      if (request === latestRequest.current) setError(errorMessage(caught));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (userId === null) {
      latestRequest.current += 1;
      setWallet(null);
      setError(null);
      setLoading(false);
      return;
    }
    void refresh();
  }, [userId, refresh]);

  const topUp = useCallback(async (amount: number) => {
    const result = await walletApi.topUp(amount);
    latestRequest.current += 1; // anything still loading predates this top-up
    setWallet((current) => ({
      balance: result.balance,
      transactions: [result.transaction, ...(current?.transactions ?? [])],
    }));
    setLoading(false);
    return result;
  }, []);

  const value = useMemo<WalletContextValue>(
    () => ({ wallet, balance: wallet?.balance ?? null, loading, error, refresh, topUp }),
    [wallet, loading, error, refresh, topUp],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const context = useContext(WalletContext);
  if (!context) throw new Error('useWallet must be used inside <WalletProvider>');
  return context;
}
