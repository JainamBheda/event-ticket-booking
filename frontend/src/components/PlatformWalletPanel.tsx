import type { Revenue } from '../api/types';
import { formatDateTime, formatMoney } from '../lib/format';
import { FormError } from './FormError';
import { WalletIcon } from './icons';

interface PlatformWalletPanelProps {
  /** null while loading. */
  revenue: Revenue | null;
  error: string | null;
}

/** Admin view of the money customers paid for bookings, refunds sent back, and recent activity. */
export function PlatformWalletPanel({ revenue, error }: PlatformWalletPanelProps) {
  const stats = [
    { id: 'revenue-collected', label: 'Collected from bookings', value: revenue?.collected, tone: 'text-ink-900' },
    { id: 'revenue-refunded', label: 'Refunded to customers', value: revenue?.refunded, tone: 'text-ink-500' },
  ];

  return (
    <section aria-labelledby="platform-wallet-heading" className="card overflow-hidden">
      <div className="grid gap-px bg-paper-200 lg:grid-cols-3">
        <div className="dot-grid bg-ink-950 p-6 text-paper-50">
          <h2 id="platform-wallet-heading" className="flex items-center gap-2 text-sm font-semibold text-paper-200">
            <WalletIcon className="size-5 text-lime-400" /> Net balance
          </h2>
          <p data-testid="revenue-balance" className="mt-2 font-display text-4xl font-bold tracking-tight">
            {revenue ? formatMoney(revenue.balance) : '…'}
          </p>
          <p className="mt-1 text-xs text-paper-200">Payments received minus refunds (demo money).</p>
        </div>
        {stats.map((stat) => (
          <div key={stat.id} className="bg-paper-50 p-6">
            <p className="text-sm text-ink-500">{stat.label}</p>
            <p data-testid={stat.id} className={`mt-2 font-display text-3xl font-bold ${stat.tone}`}>
              {stat.value === undefined ? '…' : formatMoney(stat.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="border-t border-paper-200 p-6">
        <h3 className="text-sm font-bold text-ink-900">Recent payments and refunds</h3>
        <FormError message={error} />
        {revenue && revenue.transactions.length === 0 && (
          <p className="mt-3 rounded-xl bg-paper-100 px-4 py-6 text-center text-sm text-ink-500">
            No payments yet. Money appears here as soon as a customer books tickets.
          </p>
        )}
        {revenue && revenue.transactions.length > 0 && (
          <div className="mt-3 max-h-80 overflow-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs font-semibold tracking-wide text-ink-500 uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-4">Customer</th>
                  <th scope="col" className="py-2 pr-4">Details</th>
                  <th scope="col" className="py-2 pr-4">When</th>
                  <th scope="col" className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-200">
                {revenue.transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-semibold text-ink-800">{transaction.user.name}</p>
                      <p className="text-xs text-ink-500">{transaction.user.email}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-ink-600">{transaction.description}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-ink-500">
                      {formatDateTime(transaction.createdAt)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-bold ${
                        transaction.amount < 0 ? 'text-ink-400' : 'text-ink-950'
                      }`}
                    >
                      {formatMoney(transaction.amount, { signed: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
