import type { Express } from 'express';
import { createApp } from '../../src/app';

/** Builds a fresh application instance for a test. */
export function buildTestApp(): Express {
  return createApp();
}
