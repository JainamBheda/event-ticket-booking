import cors from 'cors';
import express, { type Express } from 'express';
import { BcryptPasswordHasher } from './auth/passwordHasher';
import { JwtTokenService } from './auth/tokenService';
import { systemClock, type Clock } from './clock';
import type { Database } from './db/database';
import { sqliteTransactionRunner } from './db/transaction';
import { createAuthenticate } from './http/middleware/authenticate';
import { createFrontendRouter } from './http/frontend';
import { errorHandler, notFoundHandler } from './http/middleware/errorHandler';
import { createAdminRouter } from './http/routes/adminRoutes';
import { createAuthRouter } from './http/routes/authRoutes';
import { createBookingRouter } from './http/routes/bookingRoutes';
import { createEventRouter } from './http/routes/eventRoutes';
import { createHoldRouter } from './http/routes/holdRoutes';
import { createWalletRouter } from './http/routes/walletRoutes';
import { SqliteBookingRepository } from './repositories/bookingRepository';
import { SqliteEventRepository } from './repositories/eventRepository';
import { SqliteHoldRepository } from './repositories/holdRepository';
import { SqliteUserRepository } from './repositories/userRepository';
import { SqliteWalletRepository } from './repositories/walletRepository';
import { AuthService } from './services/authService';
import { BookingService } from './services/bookingService';
import { EventService } from './services/eventService';
import { WalletService } from './services/walletService';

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
  /** Folder with the built frontend to serve next to the API (one-service deployment). Omit for API only. */
  staticDir?: string | undefined;
}

/** The app plus the services the server process drives itself (e.g. background jobs). */
export interface BuiltApp {
  app: Express;
  bookingService: BookingService;
}

/**
 * Builds the Express application and wires its dependencies (composition root).
 * Kept separate from `server.ts` so tests can exercise the app without opening a port.
 */
export function createApp(deps: AppDependencies): Express {
  return buildApp(deps).app;
}

export function buildApp(deps: AppDependencies): BuiltApp {
  const clock = deps.clock ?? systemClock;

  // Repositories (SQLite)
  const users = new SqliteUserRepository(deps.db);
  const events = new SqliteEventRepository(deps.db);
  const bookings = new SqliteBookingRepository(deps.db);
  const holds = new SqliteHoldRepository(deps.db);
  const wallets = new SqliteWalletRepository(deps.db);
  const transaction = sqliteTransactionRunner(deps.db);

  // Services (business rules)
  const tokens = new JwtTokenService(deps.jwtSecret, deps.jwtExpiresIn ?? '1d');
  const walletService = new WalletService(wallets, transaction, clock);
  const authService = new AuthService(
    users,
    new BcryptPasswordHasher(deps.bcryptRounds ?? 10),
    tokens,
    clock,
  );
  const bookingService = new BookingService(events, bookings, holds, walletService, transaction, clock);
  // Deleting an event first refunds its confirmed bookings (BookingService is a deletion hook).
  const eventService = new EventService(events, clock, transaction, [bookingService]);

  // HTTP
  const authenticate = createAuthenticate(tokens, users);
  const app = express();
  app.use(cors({ origin: deps.corsOrigin ?? '*' }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(authService, authenticate));
  app.use('/api/events', createEventRouter(eventService, bookingService, authenticate));
  app.use('/api/bookings', createBookingRouter(bookingService, authenticate));
  app.use('/api/holds', createHoldRouter(bookingService, authenticate));
  app.use('/api/wallet', createWalletRouter(walletService, authenticate));
  app.use('/api/admin', createAdminRouter(walletService, authenticate));
  if (deps.staticDir) {
    app.use(createFrontendRouter(deps.staticDir));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return { app, bookingService };
}
