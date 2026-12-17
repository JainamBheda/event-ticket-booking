import type { Database } from '../db/database';
import type { PlatformTransaction, WalletTransaction, WalletTransactionType } from '../domain/wallet';

export type NewWalletTransaction = Omit<WalletTransaction, 'id'>;

/** Persistence for wallet balances and the wallet ledger. */
export interface WalletRepository {
  /** The user's balance in cents, or undefined if the user doesn't exist. */
  balanceOf(userId: number): number | undefined;
  /** Adds money and returns the new balance. */
  credit(userId: number, amountCents: number): number;
  /**
   * Takes money only if the balance covers it (one atomic statement).
   * Returns the new balance, or undefined when the balance is too low.
   */
  debit(userId: number, amountCents: number): number | undefined;
  record(entry: NewWalletTransaction): WalletTransaction;
  /** The user's most recent ledger entries, newest first. */
  historyOf(userId: number, limit: number): WalletTransaction[];
  /** What is still held for a booking: payments minus refunds, in cents (0 if never paid). */
  netPaidForBooking(bookingId: number): number;
  /** Totals of booking payments and refunds across all users, in cents. */
  platformTotals(): { collectedCents: number; refundedCents: number };
  /** Most recent payments and refunds across all users, newest first. */
  recentPlatformActivity(limit: number): PlatformTransaction[];
  /** Every payment and refund across all users, newest first (the full ledger, for exports). */
  allPlatformActivity(): PlatformTransaction[];
}

interface WalletTransactionRow {
  id: number;
  user_id: number;
  booking_id: number | null;
  type: WalletTransactionType;
  amount_cents: number;
  balance_after_cents: number;
  description: string;
  created_at: string;
}

interface PlatformTransactionRow extends WalletTransactionRow {
  user_name: string;
  user_email: string;
}

function toWalletTransaction(row: WalletTransactionRow): WalletTransaction {
  return {
    id: row.id,
    userId: row.user_id,
    bookingId: row.booking_id,
    type: row.type,
    amountCents: row.amount_cents,
    balanceAfterCents: row.balance_after_cents,
    description: row.description,
    createdAt: row.created_at,
  };
}

export class SqliteWalletRepository implements WalletRepository {
  constructor(private readonly db: Database) {}

  balanceOf(userId: number): number | undefined {
    const row = this.db.prepare('SELECT wallet_balance_cents FROM users WHERE id = ?').get(userId) as
      | { wallet_balance_cents: number }
      | undefined;
    return row?.wallet_balance_cents;
  }

  credit(userId: number, amountCents: number): number {
    this.db
      .prepare('UPDATE users SET wallet_balance_cents = wallet_balance_cents + ? WHERE id = ?')
      .run(amountCents, userId);
    return this.balanceOf(userId) ?? 0;
  }

  debit(userId: number, amountCents: number): number | undefined {
    const result = this.db
      .prepare(
        'UPDATE users SET wallet_balance_cents = wallet_balance_cents - ? WHERE id = ? AND wallet_balance_cents >= ?',
      )
      .run(amountCents, userId, amountCents);
    return result.changes > 0 ? this.balanceOf(userId) : undefined;
  }

  record(entry: NewWalletTransaction): WalletTransaction {
    const result = this.db
      .prepare(
        `INSERT INTO wallet_transactions
           (user_id, booking_id, type, amount_cents, balance_after_cents, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.userId,
        entry.bookingId,
        entry.type,
        entry.amountCents,
        entry.balanceAfterCents,
        entry.description,
        entry.createdAt,
      );
    return { id: Number(result.lastInsertRowid), ...entry };
  }

  historyOf(userId: number, limit: number): WalletTransaction[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?',
      )
      .all(userId, limit) as unknown as WalletTransactionRow[];
    return rows.map(toWalletTransaction);
  }

  netPaidForBooking(bookingId: number): number {
    // Payments are negative and refunds positive (user's side), so the sum is minus what is held.
    const row = this.db
      .prepare(
        "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM wallet_transactions WHERE booking_id = ? AND type IN ('payment', 'refund')",
      )
      .get(bookingId) as { total: number };
    return -row.total;
  }

  platformTotals(): { collectedCents: number; refundedCents: number } {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN type = 'payment' THEN -amount_cents END), 0) AS collected,
                COALESCE(SUM(CASE WHEN type = 'refund'  THEN  amount_cents END), 0) AS refunded
           FROM wallet_transactions`,
      )
      .get() as { collected: number; refunded: number };
    return { collectedCents: row.collected, refundedCents: row.refunded };
  }

  recentPlatformActivity(limit: number): PlatformTransaction[] {
    return this.platformActivity(limit);
  }

  allPlatformActivity(): PlatformTransaction[] {
    // In SQLite a negative LIMIT means "no limit".
    return this.platformActivity(-1);
  }

  private platformActivity(limit: number): PlatformTransaction[] {
    const rows = this.db
      .prepare(
        `SELECT t.*, u.name AS user_name, u.email AS user_email
           FROM wallet_transactions t
           JOIN users u ON u.id = t.user_id
          WHERE t.type IN ('payment', 'refund')
          ORDER BY t.created_at DESC, t.id DESC
          LIMIT ?`,
      )
      .all(limit) as unknown as PlatformTransactionRow[];
    return rows.map((row) => ({
      ...toWalletTransaction(row),
      user: { id: row.user_id, name: row.user_name, email: row.user_email },
    }));
  }
}
