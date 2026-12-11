export const WALLET_TRANSACTION_TYPES = ['top_up', 'payment', 'refund'] as const;

export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPES)[number];

/** Largest single top-up of demo money, in rupees. */
export const MAX_TOP_UP_RUPEES = 100_000;

/**
 * One movement of money in a user's wallet (append-only ledger).
 * `amountCents` is signed from the user's side: positive for top-ups and refunds,
 * negative for payments.
 */
export interface WalletTransaction {
  id: number;
  userId: number;
  bookingId: number | null;
  type: WalletTransactionType;
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  createdAt: string;
}

export interface Wallet {
  balanceCents: number;
  transactions: WalletTransaction[];
}

/** A payment or refund as the platform (admin) sees it, with the customer involved. */
export interface PlatformTransaction extends WalletTransaction {
  user: { id: number; name: string; email: string };
}

/**
 * The platform's side of the wallet: money taken for bookings minus refunds paid out.
 * Top-ups are demo money entering the system, not revenue, so they are not counted.
 */
export interface PlatformRevenue {
  collectedCents: number;
  refundedCents: number;
  balanceCents: number;
  transactions: PlatformTransaction[];
}
