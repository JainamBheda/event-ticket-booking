import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { adminApi, walletApi } from '../api/endpoints';
import type { Revenue, TopUpResponse, Wallet } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../components/FormError';

interface WalletContextValue {
  /** A customer's own wallet; null until it has loaded, when logged out, and for admins. */
  wallet: Wallet | null;
  /** For admins: the platform wallet, where customers' payments are credited. */
  revenue: Revenue | null;
  /** The customer's balance, or the platform's net balance for an admin; null while unknown. */
  balance: number | null;
  loading: boolean;
  error: string | null;
  /** Re-reads the wallet (or the platform wallet), e.g. after a booking was paid for or refunded. */
  refresh: () => Promise<void>;
  /** Adds demo money; rejects with the API error if the amount is refused. */
  topUp: (amount: number) => Promise<TopUpResponse>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

/**
 * Keeps the logged-in account's money in one place, so the header balance, the wallet page and
 * the booking dialog always agree. Customers have a personal demo wallet; for an admin this is
 * the platform wallet that customers' payments are credited to. Reloads when the account changes.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  const { user, isAdmin } = useAuth();
  const userId = user?.id ?? null;
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [revenue, setRevenue] = useState<Revenue | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the newest request may update state, so a slow, stale response can't win.
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    setLoading(true);
    try {
      if (isAdmin) {
        const fresh = await adminApi.revenue();
        if (request === latestRequest.current) setRevenue(fresh);
      } else {
        const fresh = await walletApi.get();
        if (request === latestRequest.current) setWallet(fresh);
      }
      if (request === latestRequest.current) setError(null);
    } catch (caught) {
      if (request === latestRequest.current) setError(errorMessage(caught));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    // A different account (or role): forget the previous one's money first.
    latestRequest.current += 1;
    setWallet(null);
    setRevenue(null);
    if (userId === null) {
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
    () => ({
      wallet,
      revenue,
      balance: (isAdmin ? revenue?.balance : wallet?.balance) ?? null,
      loading,
      error,
      refresh,
      topUp,
    }),
    [wallet, revenue, isAdmin, loading, error, refresh, topUp],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const context = useContext(WalletContext);
  if (!context) throw new Error('useWallet must be used inside <WalletProvider>');
  return context;
}
