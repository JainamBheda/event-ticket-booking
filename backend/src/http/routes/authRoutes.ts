import { Router } from 'express';
import type { AuthService } from '../../services/authService';
import { registerSchema } from '../validation/authSchemas';
import { parseOrThrow } from '../validation/validate';

/** /api/auth - registration and login. */
export function createAuthRouter(authService: AuthService): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const input = parseOrThrow(registerSchema, req.body ?? {});
    const result = await authService.register(input);
    res.status(201).json(result);
  });

  return router;
}
