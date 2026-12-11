import { Router, type RequestHandler } from 'express';
import { fromCents } from '../../domain/money';
import type { WalletService } from '../../services/walletService';
import { requireAdmin } from '../middleware/requireAdmin';
import { presentPlatformTransaction } from '../presenters';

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

  return router;
}
