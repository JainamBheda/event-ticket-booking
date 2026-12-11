import { useEffect } from 'react';
import { PlatformWalletPanel } from '../components/PlatformWalletPanel';
import { useWallet } from '../wallet/WalletContext';

/** The admin's wallet: where every payment customers make for tickets is credited. */
export function PlatformWalletPage() {
  const { revenue, error, refresh } = useWallet();

  // Always show up-to-date figures when the page is opened.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink-900">Platform wallet</h1>
        <p className="mt-1 text-ink-500">
          Customers' ticket payments are credited here. Refunds for cancelled bookings and deleted events go back to
          the customers' wallets.
        </p>
      </div>
      <PlatformWalletPanel revenue={revenue} error={error} />
    </div>
  );
}
