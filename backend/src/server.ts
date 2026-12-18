/**
 * Process entry point: loads config, opens the SQLite file and starts listening.
 */
import { buildApp } from './app';
import { loadConfig, mailWarnings } from './config';
import { openDatabase } from './db/database';
import { importRealEvents } from './importers/importRealEvents';
import { createMailer } from './tickets/mailer';

const config = loadConfig();
const db = openDatabase(config.databasePath);
const { app, bookingService, ticketService } = buildApp({
  db,
  jwtSecret: config.jwtSecret,
  jwtExpiresIn: config.jwtExpiresIn,
  bcryptRounds: config.bcryptRounds,
  corsOrigin: config.corsOrigin,
  staticDir: config.staticDir,
  mailer: createMailer(config.mail),
  publicAppUrl: config.publicAppUrl,
});

/** Unpaid seat holds go back on sale once their 10 minutes are up (requests also tidy them up as they go). */
const HOLD_SWEEP_MS = 30_000;
const holdSweeper = setInterval(() => {
  try {
    bookingService.releaseExpiredHolds();
  } catch (error) {
    console.error('Releasing expired seat holds failed:', error);
  }
}, HOLD_SWEEP_MS);
holdSweeper.unref();

const server = app.listen(config.port, () => {
  console.log(`Event Booking API listening on http://localhost:${config.port} (db: ${config.databasePath})`);
  if (config.staticDir) console.log(`Serving the frontend from ${config.staticDir}`);
  console.log(
    config.mail.smtp
      ? `Ticket emails go out through ${config.mail.smtp.host}`
      : `Ticket emails are saved to ${config.mail.outboxDir} (set SMTP_HOST to send them)`,
  );
  for (const warning of mailWarnings(config.mail)) console.warn(`Warning: ${warning}`);
  if (config.importEvents.onStart) {
    // In the background, so the app is up straight away; imported events appear as they are saved.
    importRealEvents(db, config.importEvents).catch((error: unknown) => {
      console.error('Importing real events failed:', error);
    });
  }
});

function shutdown(signal: string): void {
  console.log(`${signal} received, shutting down...`);
  clearInterval(holdSweeper);
  server.close(() => {
    // Let ticket emails that are on their way finish before the database closes.
    void ticketService.settled().finally(() => {
      db.close();
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
