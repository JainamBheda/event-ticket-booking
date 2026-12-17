import type { Clock } from '../clock';
import type { TransactionRunner } from '../db/transaction';
import { shareOf } from '../domain/booking';
import { formatRupees } from '../domain/money';
import type { PlatformRevenue, PlatformTransaction, Wallet, WalletTransaction } from '../domain/wallet';
import { NotFoundError, PaymentRequiredError } from '../errors';
import type { WalletRepository } from '../repositories/walletRepository';
import type { Payments } from './payments';

/** How many ledger entries the wallet and revenue pages show. */
const HISTORY_LIMIT = 50;

/**
 * The demo wallet: users add play money and pay for bookings with it; the platform
 * (admin) side sees the money collected and refunded.
 * Every change to a balance is written together with a ledger entry, in one transaction.
 */
export class WalletService implements Payments {
  constructor(
    private readonly wallets: WalletRepository,
    private readonly transaction: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  getWallet(userId: number): Wallet {
    return {
      balanceCents: this.balanceOrThrow(userId),
      transactions: this.wallets.historyOf(userId, HISTORY_LIMIT),
    };
  }

  /** Adds demo money (validated at the HTTP boundary: positive, capped per top-up). */
  topUp(userId: number, amountCents: number): { balanceCents: number; transaction: WalletTransaction } {
    return this.transaction(() => {
      this.balanceOrThrow(userId);
      const balanceCents = this.wallets.credit(userId, amountCents);
      const transaction = this.record(userId, null, 'top_up', amountCents, balanceCents, 'Added money to wallet');
      return { balanceCents, transaction };
    });
  }

  chargeForBooking({
    userId,
    bookingId,
    amountCents,
    description,
  }: {
    userId: number;
    bookingId: number;
    amountCents: number;
    description: string;
  }): void {
    this.transaction(() => {
      const balanceCents = this.wallets.debit(userId, amountCents);
      if (balanceCents === undefined) {
        const available = this.wallets.balanceOf(userId) ?? 0;
        throw new PaymentRequiredError(
          `Insufficient wallet balance: this booking costs ${formatRupees(amountCents)} but your wallet has ` +
            `${formatRupees(available)}. Add money to your wallet and try again.`,
        );
      }
      this.record(userId, bookingId, 'payment', -amountCents, balanceCents, description);
    });
  }

  refundBooking({
    userId,
    bookingId,
    description,
    percent = 100,
  }: {
    userId: number;
    bookingId: number;
    description: string;
    percent?: number;
  }): number {
    return this.transaction(() => {
      // Refund from exactly what is still held, so a booking is never refunded twice and
      // bookings made before wallets existed (never paid) get nothing back.
      const refundCents = shareOf(this.wallets.netPaidForBooking(bookingId), percent);
      if (refundCents <= 0) return 0;
      const balanceCents = this.wallets.credit(userId, refundCents);
      this.record(userId, bookingId, 'refund', refundCents, balanceCents, description);
      return refundCents;
    });
  }

  /** The admin view: what has come in from bookings, what went back out, and recent activity. */
  platformRevenue(): PlatformRevenue {
    const { collectedCents, refundedCents } = this.wallets.platformTotals();
    return {
      collectedCents,
      refundedCents,
      balanceCents: collectedCents - refundedCents,
      transactions: this.wallets.recentPlatformActivity(HISTORY_LIMIT),
    };
  }

  /** Every payment and refund ever made, newest first: the full ledger behind the admin's CSV export. */
  platformLedger(): PlatformTransaction[] {
    return this.wallets.allPlatformActivity();
  }

  private record(
    userId: number,
    bookingId: number | null,
    type: WalletTransaction['type'],
    amountCents: number,
    balanceAfterCents: number,
    description: string,
  ): WalletTransaction {
    return this.wallets.record({
      userId,
      bookingId,
      type,
      amountCents,
      balanceAfterCents,
      description,
      createdAt: this.clock.now().toISOString(),
    });
  }

  private balanceOrThrow(userId: number): number {
    const balance = this.wallets.balanceOf(userId);
    if (balance === undefined) throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    return balance;
  }
}
