import { Router, type RequestHandler } from 'express';
import { fromCents } from '../../domain/money';
import type { WalletService } from '../../services/walletService';
import { presentWalletTransaction } from '../presenters';
import { currentUser } from '../requestContext';
import { topUpSchema } from '../validation/walletSchemas';
import { parseOrThrow } from '../validation/validate';

/** /api/wallet - the logged-in user's demo wallet. */
export function createWalletRouter(walletService: WalletService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', (req, res) => {
    const wallet = walletService.getWallet(currentUser(req).id);
    res.json({
      balance: fromCents(wallet.balanceCents),
      transactions: wallet.transactions.map(presentWalletTransaction),
    });
  });

  router.post('/top-up', (req, res) => {
    const { amountCents } = parseOrThrow(topUpSchema, req.body ?? {});
    const result = walletService.topUp(currentUser(req).id, amountCents);
    res.status(201).json({
      balance: fromCents(result.balanceCents),
      transaction: presentWalletTransaction(result.transaction),
    });
  });

  return router;
}
