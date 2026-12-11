import { z } from 'zod';
import { hasAtMostTwoDecimals, toCents } from '../../domain/money';
import { MAX_TOP_UP_RUPEES } from '../../domain/wallet';

/** POST /api/wallet/top-up - e.g. { "amount": 2000 } (rupees). Output is in cents. */
export const topUpSchema = z
  .object({
    amount: z
      .number({ error: 'Amount must be a number' })
      .positive('Amount must be greater than zero')
      .max(MAX_TOP_UP_RUPEES, `You can add at most ₹${MAX_TOP_UP_RUPEES.toLocaleString('en-IN')} at a time`)
      .refine(hasAtMostTwoDecimals, 'Amount can have at most two decimal places'),
  })
  .transform(({ amount }) => ({ amountCents: toCents(amount) }));
