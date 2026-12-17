import { describe, expect, it } from 'vitest';
import { formatMoney, formatPrice, localDateStamp, toIsoFromLocalInput, toLocalInputValue } from './format';

describe('formatPrice', () => {
  it('formats whole rupees without decimals, using Indian digit grouping', () => {
    expect(formatPrice(1499)).toBe('₹1,499');
    expect(formatPrice(150000)).toBe('₹1,50,000');
  });

  it('keeps paise when present', () => {
    expect(formatPrice(49.99)).toBe('₹49.99');
    expect(formatPrice(25.5)).toBe('₹25.50');
  });

  it('shows free events as Free', () => {
    expect(formatPrice(0)).toBe('Free');
  });
});

describe('datetime-local conversion', () => {
  it('round-trips between an ISO timestamp and a datetime-local input value', () => {
    const iso = '2030-02-01T18:30:00.000Z';

    const local = toLocalInputValue(iso);

    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(toIsoFromLocalInput(local)).toBe(iso);
  });
});

describe('formatMoney', () => {
  it('always shows an amount, including zero', () => {
    expect(formatMoney(0)).toBe('₹0');
    expect(formatMoney(2000)).toBe('₹2,000');
    expect(formatMoney(1500.5)).toBe('₹1,500.50');
  });

  it('can show the sign of a ledger entry', () => {
    expect(formatMoney(2000, { signed: true })).toBe('+₹2,000');
    expect(formatMoney(-1499, { signed: true })).toBe('−₹1,499');
    expect(formatMoney(0, { signed: true })).toBe('₹0');
  });
});

describe('localDateStamp', () => {
  it('gives the local day as YYYY-MM-DD, zero-padded', () => {
    expect(localDateStamp(new Date(2030, 0, 5, 23, 59))).toBe('2030-01-05');
    expect(localDateStamp(new Date(2030, 10, 30))).toBe('2030-11-30');
  });
});
