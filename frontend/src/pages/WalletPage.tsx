import { useState, type FormEvent } from 'react';
import type { WalletTransaction } from '../api/types';
import { errorMessage, FormError } from '../components/FormError';
import { ArrowDownIcon, ArrowUpIcon, TicketIcon, WalletIcon } from '../components/icons';
import { useToast } from '../components/Toast';
import { formatDateTime, formatMoney } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';

/** One-click top-up amounts, in rupees. */
const QUICK_AMOUNTS = [2000, 5000, 10000];
/** Matches the server's limit for a single top-up. */
const MAX_TOP_UP = 100_000;

/** Checks a typed amount the same way the server will, so mistakes are caught before sending. */
function amountProblem(text: string): string | null {
  const amount = Number(text);
  if (!text.trim() || !Number.isFinite(amount) || amount <= 0) return 'Enter an amount greater than ₹0';
  if (amount > MAX_TOP_UP) return `You can add at most ${formatMoney(MAX_TOP_UP)} at a time`;
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    return 'Amount can have at most two decimal places';
  }
  return null;
}

const TRANSACTION_STYLES: Record<WalletTransaction['type'], { icon: typeof WalletIcon; tone: string; label: string }> = {
  top_up: { icon: ArrowDownIcon, tone: 'bg-emerald-100 text-emerald-700', label: 'Added' },
  payment: { icon: TicketIcon, tone: 'bg-indigo-100 text-indigo-700', label: 'Paid' },
  refund: { icon: ArrowUpIcon, tone: 'bg-amber-100 text-amber-700', label: 'Refund' },
};

export function WalletPage() {
  const { wallet, error: loadError, topUp } = useWallet();
  const toast = useToast();
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function add(amount: number): Promise<boolean> {
    setError(null);
    setPending(true);
    try {
      await topUp(amount);
      toast.success(`${formatMoney(amount)} added to your wallet`);
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setPending(false);
    }
  }

  async function addCustom(event: FormEvent) {
    event.preventDefault();
    const problem = amountProblem(custom);
    if (problem) {
      setError(problem);
      return;
    }
    if (await add(Number(custom))) setCustom('');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">My wallet</h1>
        <p className="mt-1 text-slate-500">Add money once, then pay for tickets in a single click.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-600 p-6 text-white shadow-xl lg:col-span-2">
          <div className="relative z-10">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-50">
              <WalletIcon className="size-5" /> Available balance
            </p>
            <p data-testid="wallet-balance" className="mt-2 text-4xl font-extrabold tracking-tight">
              {wallet ? formatMoney(wallet.balance) : '…'}
            </p>
            <p className="mt-6 rounded-xl bg-white/15 px-3 py-2 text-xs leading-relaxed text-emerald-50">
              This is <strong>demo money</strong> for trying out TicketNest. No real payment is taken and it
              can't be withdrawn.
            </p>
          </div>
          <div className="pointer-events-none absolute -right-12 -bottom-16 size-56 rounded-full bg-white/10 blur-2xl" />
        </section>

        <section aria-labelledby="add-money-heading" className="card p-6 lg:col-span-3">
          <h2 id="add-money-heading" className="text-lg font-bold text-slate-900">
            Add money
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Pick an amount, or enter your own (up to {formatMoney(MAX_TOP_UP)} at a time).
          </p>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {QUICK_AMOUNTS.map((amount) => (
              <button
                key={amount}
                type="button"
                className="btn-secondary py-3 text-base font-bold"
                onClick={() => void add(amount)}
                disabled={pending}
              >
                Add {formatMoney(amount)}
              </button>
            ))}
          </div>

          <form onSubmit={addCustom} noValidate className="mt-5 flex flex-wrap items-end gap-3">
            <div className="min-w-40 flex-1">
              <label htmlFor="custom-amount" className="label">
                Other amount (₹)
              </label>
              <input
                id="custom-amount"
                type="number"
                inputMode="decimal"
                min={1}
                max={MAX_TOP_UP}
                step="0.01"
                placeholder="e.g. 750"
                className="input"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-primary" disabled={pending}>
              {pending ? 'Adding...' : 'Add money'}
            </button>
          </form>

          <div className="mt-4">
            <FormError message={error} />
          </div>
        </section>
      </div>

      <section aria-labelledby="history-heading" className="card p-6">
        <h2 id="history-heading" className="text-lg font-bold text-slate-900">
          Transaction history
        </h2>
        <FormError message={loadError} />
        {!wallet ? (
          <div className="mt-4 space-y-3" aria-label="Loading transactions">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : wallet.transactions.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No transactions yet. Add money above to get started.
          </p>
        ) : (
          <ul aria-label="Transactions" className="mt-4 divide-y divide-slate-100">
            {wallet.transactions.map((transaction) => {
              const style = TRANSACTION_STYLES[transaction.type];
              const Icon = style.icon;
              return (
                <li key={transaction.id} className="flex items-center gap-4 py-3">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-full ${style.tone}`}>
                    <Icon className="size-5" />
                    <span className="sr-only">{style.label}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{transaction.description}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(transaction.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-sm font-bold ${transaction.amount < 0 ? 'text-slate-900' : 'text-emerald-600'}`}
                    >
                      {formatMoney(transaction.amount, { signed: true })}
                    </p>
                    <p className="text-xs text-slate-500">Balance {formatMoney(transaction.balanceAfter)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
