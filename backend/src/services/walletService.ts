import type { Clock } from '../clock';
import type { TransactionRunner } from '../db/transaction';
import type { Wallet, WalletTransaction } from '../domain/wallet';
import { NotFoundError } from '../errors';
import type { WalletRepository } from '../repositories/walletRepository';

/** How many ledger entries the wallet page shows. */
const HISTORY_LIMIT = 50;

/**
 * The demo wallet: users add play money and pay for bookings with it.
 * Every change to a balance is written together with a ledger entry, in one transaction.
 */
export class WalletService {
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
      const transaction = this.wallets.record({
        userId,
        bookingId: null,
        type: 'top_up',
        amountCents,
        balanceAfterCents: balanceCents,
        description: 'Added money to wallet',
        createdAt: this.clock.now().toISOString(),
      });
      return { balanceCents, transaction };
    });
  }

  private balanceOrThrow(userId: number): number {
    const balance = this.wallets.balanceOf(userId);
    if (balance === undefined) throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    return balance;
  }
}
