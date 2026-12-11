import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { formatMoney } from '../lib/format';
import { useWallet } from '../wallet/WalletContext';
import { LogOutIcon, TicketIcon, WalletIcon } from './icons';

function navClass({ isActive }: { isActive: boolean }) {
  return `rounded-lg px-3 py-2 text-sm font-semibold transition ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;
}

/** Navigation per role: customers book and pay; admins manage events and see the money come in. */
const CUSTOMER_LINKS = [
  { to: '/', label: 'Events', end: true },
  { to: '/bookings', label: 'My bookings', end: false },
  { to: '/wallet', label: 'Wallet', end: false },
];
const ADMIN_LINKS = [
  { to: '/admin', label: 'Admin', end: false },
  { to: '/wallet', label: 'Wallet', end: false },
];

/**
 * The wallet balance, always visible in the header; opens the wallet page.
 * For admins it is the platform wallet's net balance (customer payments minus refunds).
 */
function WalletChip({ isAdmin }: { isAdmin: boolean }) {
  const { balance } = useWallet();
  const name = isAdmin ? 'Platform wallet balance' : 'Wallet balance';
  return (
    <Link
      to="/wallet"
      aria-label={balance === null ? `${name} loading` : `${name} ${formatMoney(balance)}`}
      className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100"
    >
      <WalletIcon className="size-4" />
      <span>{balance === null ? '…' : formatMoney(balance)}</span>
    </Link>
  );
}

/** App shell for logged-in pages: sticky header with navigation, wallet balance and the current user. */
export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const initials = (user?.name ?? '?')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link
            to={isAdmin ? '/admin' : '/'}
            className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-indigo-600 to-fuchsia-500 text-white shadow-md">
              <TicketIcon className="size-5" />
            </span>
            <span className="hidden sm:inline">TicketNest</span>
          </Link>

          <nav aria-label="Main" className="ml-2 flex items-center gap-1 overflow-x-auto">
            {(isAdmin ? ADMIN_LINKS : CUSTOMER_LINKS).map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <WalletChip isAdmin={isAdmin} />
            <div className="hidden text-right leading-tight md:block">
              <p className="text-sm font-semibold text-slate-800">{user?.name}</p>
              <p className="text-xs text-slate-500">{isAdmin ? 'Administrator' : user?.email}</p>
            </div>
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white"
            >
              {initials}
            </span>
            <button type="button" onClick={logout} className="btn-secondary px-3" title="Log out">
              <LogOutIcon />
              <span className="sr-only sm:not-sr-only">Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        TicketNest - book concerts, conferences, sports and more.
      </footer>
    </div>
  );
}
