import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schema';

export type Database = DatabaseSync;

const IN_MEMORY = ':memory:';

/**
 * Opens (or creates) the SQLite database at `path` and applies the schema.
 * Uses Node's built-in `node:sqlite` driver, so there is no native module to compile.
 * `:memory:` is supported for fast, isolated tests; the running app always uses a file.
 */
export function openDatabase(path: string): Database {
  if (path !== IN_MEMORY) {
    mkdirSync(dirname(path), { recursive: true });
  }

  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  if (path !== IN_MEMORY) {
    // Write-ahead logging lets readers continue while a booking is being written.
    db.exec('PRAGMA journal_mode = WAL');
  }
  db.exec(SCHEMA_SQL);
  return db;
}

/**
 * Runs `work` inside a transaction: commits if it returns, rolls back if it throws.
 * `BEGIN IMMEDIATE` takes the write lock up front, so two bookings can never read
 * the same seat count and both succeed.
 */
export function inTransaction<T>(db: Database, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
