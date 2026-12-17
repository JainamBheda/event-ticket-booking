const wholeRupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const rupeesAndPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹1,499 / ₹49.99 / Free */
export function formatPrice(amount: number): string {
  if (amount === 0) return 'Free';
  return Number.isInteger(amount) ? wholeRupees.format(amount) : rupeesAndPaise.format(amount);
}

/**
 * ₹0 / ₹2,000 / ₹1,500.50 - for wallet amounts, where zero is a balance, not "Free".
 * With `signed`, ledger entries read +₹2,000 / −₹1,499.
 */
export function formatMoney(amount: number, { signed = false }: { signed?: boolean } = {}): string {
  const magnitude = Math.abs(amount);
  const formatted = Number.isInteger(magnitude) ? wholeRupees.format(magnitude) : rupeesAndPaise.format(magnitude);
  if (amount < 0) return `${signed ? '−' : '-'}${formatted}`;
  return signed && amount > 0 ? `+${formatted}` : formatted;
}

/** "Sat, 1 Feb 2030" in the viewer's timezone. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "7:30 pm" in the viewer's timezone. */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(iso: string): string {
  return `${formatDate(iso)}, ${formatTime(iso)}`;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** "2030-01-31": the viewer's local day, in a form that sorts well in file names. */
export function localDateStamp(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** ISO timestamp -> value for <input type="datetime-local"> (viewer's local time). */
export function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** <input type="datetime-local"> value (local time) -> ISO timestamp in UTC. */
export function toIsoFromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

/** <input type="date"> value -> ISO timestamp for the start or end of that local day. */
export function localDayBoundary(date: string, edge: 'start' | 'end'): string {
  const time = edge === 'start' ? 'T00:00:00.000' : 'T23:59:59.999';
  return new Date(`${date}${time}`).toISOString();
}
