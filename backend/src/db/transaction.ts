import { inTransaction, type Database } from './database';

/**
 * Runs work atomically. Services depend on this function type rather than on SQLite,
 * so the transaction mechanism can be swapped without touching business logic.
 */
export type TransactionRunner = <T>(work: () => T) => T;

export function sqliteTransactionRunner(db: Database): TransactionRunner {
  return (work) => inTransaction(db, work);
}
