/**
 * Money helpers. Amounts are stored and calculated as integer cents so that
 * e.g. 3 x 19.99 is exactly 59.97, never 59.970000000000006.
 */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/** True when `amount` has no more than two decimal places (allowing for float noise). */
export function hasAtMostTwoDecimals(amount: number): boolean {
  return Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
}
