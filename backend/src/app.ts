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
import { createTicketRouter } from './http/routes/ticketRoutes';
import { createWalletRouter } from './http/routes/walletRoutes';
import { SqliteBookingRepository } from './repositories/bookingRepository';
import { SqliteEventRepository } from './repositories/eventRepository';
import { SqliteHoldRepository } from './repositories/holdRepository';
import { SqliteUserRepository } from './repositories/userRepository';
import { SqliteWalletRepository } from './repositories/walletRepository';
import { AuthService } from './services/authService';
import { BookingService } from './services/bookingService';
import { EventService } from './services/eventService';
import { TicketService } from './services/ticketService';
import { WalletService } from './services/walletService';
import { OutboxMailer, type Mailer } from './tickets/mailer';
import { TicketCodes } from './tickets/ticketCodes';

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
  /** Sends ticket emails. Defaults to a local outbox folder. */
  mailer?: Mailer;
  /** Where the web app is reachable, for ticket links and QR codes. */
  publicAppUrl?: string;
  /** Email each new booking's e-ticket. Default true. */
  emailTicketsAfterBooking?: boolean;
}

/** The app plus the services the server process drives itself (e.g. background jobs). */
export interface BuiltApp {
  app: Express;
  bookingService: BookingService;
  ticketService: TicketService;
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
  const ticketService = new TicketService(
    bookings,
    events,
    users,
    new TicketCodes(deps.jwtSecret),
    deps.mailer ?? new OutboxMailer('TicketNest <tickets@ticketnest.example>', './data/outbox'),
    deps.publicAppUrl ?? 'http://localhost:5173',
    deps.emailTicketsAfterBooking ?? true,
  );

  // HTTP
  const authenticate = createAuthenticate(tokens, users);
  const app = express();
  app.use(cors({ origin: deps.corsOrigin ?? '*' }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(authService, authenticate));
  app.use('/api/events', createEventRouter(eventService, bookingService, ticketService, authenticate));
  app.use('/api/bookings', createBookingRouter(bookingService, ticketService, authenticate));
  app.use('/api/holds', createHoldRouter(bookingService, ticketService, authenticate));
  app.use('/api/tickets', createTicketRouter(ticketService));
  app.use('/api/wallet', createWalletRouter(walletService, authenticate));
  app.use('/api/admin', createAdminRouter(walletService, authenticate));
  if (deps.staticDir) {
    app.use(createFrontendRouter(deps.staticDir));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return { app, bookingService, ticketService };
}
