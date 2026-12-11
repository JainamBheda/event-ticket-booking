import cors from 'cors';
import express, { type Express } from 'express';
import { BcryptPasswordHasher } from './auth/passwordHasher';
import { JwtTokenService } from './auth/tokenService';
import { systemClock, type Clock } from './clock';
import type { Database } from './db/database';
import { createAuthenticate } from './http/middleware/authenticate';
import { errorHandler, notFoundHandler } from './http/middleware/errorHandler';
import { createAuthRouter } from './http/routes/authRoutes';
import { createEventRouter } from './http/routes/eventRoutes';
import { SqliteEventRepository } from './repositories/eventRepository';
import { SqliteUserRepository } from './repositories/userRepository';
import { AuthService } from './services/authService';
import { EventService } from './services/eventService';

export interface AppDependencies {
  db: Database;
  jwtSecret: string;
  /** Defaults to the system clock; tests inject a controllable one. */
  clock?: Clock;
  /** Token lifetime, e.g. "1d" or "12h". */
  jwtExpiresIn?: string;
  /** bcrypt cost factor. */
  bcryptRounds?: number;
  /** Allowed browser origin(s). Defaults to any origin (tokens are sent in headers, not cookies). */
  corsOrigin?: string | string[];
}

/**
 * Builds the Express application and wires its dependencies (composition root).
 * Kept separate from `server.ts` so tests can exercise the app without opening a port.
 */
export function createApp(deps: AppDependencies): Express {
  const clock = deps.clock ?? systemClock;

  const users = new SqliteUserRepository(deps.db);
  const tokens = new JwtTokenService(deps.jwtSecret, deps.jwtExpiresIn ?? '1d');
  const authService = new AuthService(
    users,
    new BcryptPasswordHasher(deps.bcryptRounds ?? 10),
    tokens,
    clock,
  );
  const authenticate = createAuthenticate(tokens, users);
  const eventService = new EventService(new SqliteEventRepository(deps.db), clock);

  const app = express();
  app.use(cors({ origin: deps.corsOrigin ?? '*' }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(authService, authenticate));
  app.use('/api/events', createEventRouter(eventService, authenticate));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
