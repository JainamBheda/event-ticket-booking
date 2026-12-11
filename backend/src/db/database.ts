import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS } from './schema';

export type Database = DatabaseSync;

const IN_MEMORY = ':memory:';

/**
 * Opens (or creates) the SQLite database at `path` and brings its schema up to date.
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
  migrate(db);
  return db;
}

/** Applies the migrations this database hasn't seen yet, each in its own transaction. */
function migrate(db: Database): void {
  const { user_version: applied } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  MIGRATIONS.slice(applied).forEach((sql, index) => {
    inTransaction(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${applied + index + 1}`);
    });
  });
}

/**
 * Runs `work` inside a transaction: commits if it returns, rolls back if it throws.
 * `BEGIN IMMEDIATE` takes the write lock up front, so two bookings can never read
 * the same seat count and both succeed.
 *
 * If a transaction is already open, `work` simply joins it, so a service can call another
 * (e.g. a booking charging the wallet) and everything still commits or rolls back together.
 */
export function inTransaction<T>(db: Database, work: () => T): T {
  if (db.isTransaction) return work();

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
