import { Router, type RequestHandler } from 'express';
import type { AuthService } from '../../services/authService';
import { currentUser } from '../requestContext';
import { loginSchema, registerSchema } from '../validation/authSchemas';
import { parseOrThrow } from '../validation/validate';

/** /api/auth - registration, login and the current user's profile. */
export function createAuthRouter(authService: AuthService, authenticate: RequestHandler): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const input = parseOrThrow(registerSchema, req.body ?? {});
    const result = await authService.register(input);
    res.status(201).json(result);
  });

  router.post('/login', async (req, res) => {
    const input = parseOrThrow(loginSchema, req.body ?? {});
    const result = await authService.login(input);
    res.json(result);
  });

  router.get('/me', authenticate, (req, res) => {
    res.json({ user: currentUser(req) });
  });

  return router;
}
