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
