import express, { type Express } from 'express';
import { errorHandler, notFoundHandler } from './http/middleware/errorHandler';

/**
 * Builds the Express application.
 * Kept separate from `server.ts` so tests can exercise the app without opening a port.
 */
export function createApp(): Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
