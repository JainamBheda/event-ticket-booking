import type { Express } from 'express';
import { buildApp } from '../../src/app';
import type { Clock } from '../../src/clock';
import { openDatabase, type Database } from '../../src/db/database';
import type { BookingService } from '../../src/services/bookingService';

/** "Now" for every test, so date rules (past events, cancellation cut-off) are deterministic. */
export const TEST_NOW = new Date('2030-01-01T12:00:00.000Z');

export const TEST_JWT_SECRET = 'test-secret';

/** A clock the tests can move forward to simulate time passing. */
export class TestClock implements Clock {
  private current: Date;

  constructor(start: Date = TEST_NOW) {
    this.current = new Date(start);
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date | string): void {
    this.current = new Date(date);
  }
}

export interface TestContext {
  app: Express;
  db: Database;
  clock: TestClock;
  /** For driving background jobs (e.g. releasing expired holds) directly. */
  bookingService: BookingService;
}

/**
 * Builds a fresh app backed by its own in-memory SQLite database.
 * Low bcrypt cost keeps the suite fast; production uses the configured cost.
 */
export function createTestContext(): TestContext {
  const db = openDatabase(':memory:');
  const clock = new TestClock();
  const { app, bookingService } = buildApp({
    db,
    clock,
    jwtSecret: TEST_JWT_SECRET,
    jwtExpiresIn: '1h',
    bcryptRounds: 4,
  });
  return { app, db, clock, bookingService };
}
