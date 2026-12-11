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
    { id: 'revenue-collected', label: 'Collected from bookings', value: revenue?.collected, tone: 'text-navy-900' },
    { id: 'revenue-refunded', label: 'Refunded to customers', value: revenue?.refunded, tone: 'text-navy-500' },
  ];

  return (
    <section aria-labelledby="platform-wallet-heading" className="card overflow-hidden">
      <div className="grid gap-px bg-cream-200 lg:grid-cols-3">
        <div className="bg-linear-to-br from-navy-950 via-navy-900 to-navy-700 p-6 text-cream-50">
          <h2 id="platform-wallet-heading" className="flex items-center gap-2 text-sm font-semibold text-cream-200">
            <WalletIcon className="size-5" /> Net balance
          </h2>
          <p data-testid="revenue-balance" className="mt-2 text-4xl font-extrabold tracking-tight">
            {revenue ? formatMoney(revenue.balance) : '…'}
          </p>
          <p className="mt-1 text-xs text-cream-200">Payments received minus refunds (demo money).</p>
        </div>
        {stats.map((stat) => (
          <div key={stat.id} className="bg-cream-50 p-6">
            <p className="text-sm text-navy-500">{stat.label}</p>
            <p data-testid={stat.id} className={`mt-2 text-3xl font-extrabold ${stat.tone}`}>
              {stat.value === undefined ? '…' : formatMoney(stat.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="border-t border-cream-200 p-6">
        <h3 className="text-sm font-bold text-navy-900">Recent payments and refunds</h3>
        <FormError message={error} />
        {revenue && revenue.transactions.length === 0 && (
          <p className="mt-3 rounded-xl bg-cream-100 px-4 py-6 text-center text-sm text-navy-500">
            No payments yet. Money appears here as soon as a customer books tickets.
          </p>
        )}
        {revenue && revenue.transactions.length > 0 && (
          <div className="mt-3 max-h-80 overflow-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs font-semibold tracking-wide text-navy-500 uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-4">Customer</th>
                  <th scope="col" className="py-2 pr-4">Details</th>
                  <th scope="col" className="py-2 pr-4">When</th>
                  <th scope="col" className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {revenue.transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-semibold text-navy-800">{transaction.user.name}</p>
                      <p className="text-xs text-navy-500">{transaction.user.email}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-navy-600">{transaction.description}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-navy-500">
                      {formatDateTime(transaction.createdAt)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-bold ${
                        transaction.amount < 0 ? 'text-navy-500' : 'text-coral-700'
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
