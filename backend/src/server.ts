/**
 * Process entry point: loads config, opens the SQLite file and starts listening.
 */
import { createApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './db/database';
import { importRealEvents } from './importers/importRealEvents';

const config = loadConfig();
const db = openDatabase(config.databasePath);
const app = createApp({
  db,
  jwtSecret: config.jwtSecret,
  jwtExpiresIn: config.jwtExpiresIn,
  bcryptRounds: config.bcryptRounds,
  corsOrigin: config.corsOrigin,
  staticDir: config.staticDir,
});

const server = app.listen(config.port, () => {
  console.log(`Event Booking API listening on http://localhost:${config.port} (db: ${config.databasePath})`);
  if (config.staticDir) console.log(`Serving the frontend from ${config.staticDir}`);
  if (config.importEvents.onStart) {
    // In the background, so the app is up straight away; imported events appear as they are saved.
    importRealEvents(db, config.importEvents).catch((error: unknown) => {
      console.error('Importing real events failed:', error);
    });
  }
});

function shutdown(signal: string): void {
  console.log(`${signal} received, shutting down...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
