import { useEffect, useState } from 'react';
import { adminApi } from '../api/endpoints';
import { errorMessage } from '../components/FormError';
import { DownloadIcon } from '../components/icons';
import { PlatformWalletPanel } from '../components/PlatformWalletPanel';
import { useToast } from '../components/Toast';
import { saveFile } from '../lib/download';
import { localDateStamp } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

/** The admin's wallet: where every payment customers make for tickets is credited. */
export function PlatformWalletPage() {
  const { revenue, error, refresh } = useWallet();
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);

  // Always show up-to-date figures when the page is opened.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Saves every payment and refund (the full ledger, not only the recent ones listed here) as a CSV file. */
  async function downloadCsv() {
    setDownloading(true);
    try {
      const csv = await adminApi.revenueCsv();
      saveFile(csv, `platform-wallet-${localDateStamp(new Date())}.csv`);
    } catch (caught) {
      toast.error(`Could not download the CSV: ${errorMessage(caught)}`);
    } finally {
      setDownloading(false);
    }
  }

  const nothingToExport = !revenue || revenue.transactions.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-900">Platform wallet</h1>
          <p className="mt-1 text-ink-500">
            Customers' ticket payments are credited here. Refunds for cancelled bookings and deleted events go back to
            the customers' wallets.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void downloadCsv()}
          disabled={downloading || nothingToExport}
          aria-busy={downloading}
          title={nothingToExport ? 'Nothing to download yet' : 'Every payment and refund, as a spreadsheet'}
        >
          <DownloadIcon /> {downloading ? 'Preparing CSV…' : 'Download as CSV'}
        </button>
      </div>
      <PlatformWalletPanel revenue={revenue} error={error} />
    </div>
  );
}
