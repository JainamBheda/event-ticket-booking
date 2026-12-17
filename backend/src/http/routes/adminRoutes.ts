import { Router, type RequestHandler } from 'express';
import { fromCents } from '../../domain/money';
import type { WalletService } from '../../services/walletService';
import { requireAdmin } from '../middleware/requireAdmin';
import { presentPlatformLedgerCsv, presentPlatformTransaction } from '../presenters';

/** /api/admin - admin-only reporting. */
export function createAdminRouter(walletService: WalletService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireAdmin);

  /** Money received from bookings, refunds paid out, and the platform's balance. */
  router.get('/revenue', (_req, res) => {
    const revenue = walletService.platformRevenue();
    res.json({
      collected: fromCents(revenue.collectedCents),
      refunded: fromCents(revenue.refundedCents),
      balance: fromCents(revenue.balanceCents),
      transactions: revenue.transactions.map(presentPlatformTransaction),
    });
  });

  /** Every payment and refund (not just the recent ones on the page) as a CSV download. */
  router.get('/revenue.csv', (_req, res) => {
    res
      .type('text/csv; charset=utf-8')
      .attachment('platform-wallet.csv')
      .send(presentPlatformLedgerCsv(walletService.platformLedger()));
  });

  return router;
}
