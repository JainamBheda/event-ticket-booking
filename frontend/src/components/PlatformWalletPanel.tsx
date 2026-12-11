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
    { id: 'revenue-collected', label: 'Collected from bookings', value: revenue?.collected, tone: 'text-slate-900' },
    { id: 'revenue-refunded', label: 'Refunded to customers', value: revenue?.refunded, tone: 'text-amber-600' },
  ];

  return (
    <section aria-labelledby="platform-wallet-heading" className="card overflow-hidden">
      <div className="grid gap-px bg-slate-100 lg:grid-cols-3">
        <div className="bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-600 p-6 text-white">
          <h2 id="platform-wallet-heading" className="flex items-center gap-2 text-sm font-semibold text-emerald-50">
            <WalletIcon className="size-5" /> Platform wallet
          </h2>
          <p data-testid="revenue-balance" className="mt-2 text-4xl font-extrabold tracking-tight">
            {revenue ? formatMoney(revenue.balance) : '…'}
          </p>
          <p className="mt-1 text-xs text-emerald-50">Net balance: payments received minus refunds (demo money).</p>
        </div>
        {stats.map((stat) => (
          <div key={stat.id} className="bg-white p-6">
            <p className="text-sm text-slate-500">{stat.label}</p>
            <p data-testid={stat.id} className={`mt-2 text-3xl font-extrabold ${stat.tone}`}>
              {stat.value === undefined ? '…' : formatMoney(stat.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-100 p-6">
        <h3 className="text-sm font-bold text-slate-900">Recent payments and refunds</h3>
        <FormError message={error} />
        {revenue && revenue.transactions.length === 0 && (
          <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            No payments yet. Money appears here as soon as a customer books tickets.
          </p>
        )}
        {revenue && revenue.transactions.length > 0 && (
          <div className="mt-3 max-h-80 overflow-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-4">Customer</th>
                  <th scope="col" className="py-2 pr-4">Details</th>
                  <th scope="col" className="py-2 pr-4">When</th>
                  <th scope="col" className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {revenue.transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-semibold text-slate-800">{transaction.user.name}</p>
                      <p className="text-xs text-slate-500">{transaction.user.email}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{transaction.description}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-slate-500">
                      {formatDateTime(transaction.createdAt)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-bold ${
                        transaction.amount < 0 ? 'text-amber-600' : 'text-emerald-600'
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
