import express, { type Express } from 'express';

/**
 * Builds the Express application.
 * Kept separate from `server.ts` so tests can exercise the app without opening a port.
 */
export function createApp(): Express {
  const app = express();
  app.use(express.json());
  return app;
}
