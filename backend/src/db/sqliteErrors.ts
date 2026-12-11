/** SQLite extended result code for a violated UNIQUE constraint. */
const SQLITE_CONSTRAINT_UNIQUE = 2067;

/**
 * True when `error` is SQLite rejecting a duplicate value. Services check for
 * duplicates up front, but the constraint is the final guard against races.
 */
export function isUniqueConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const errcode = (error as Error & { errcode?: number }).errcode;
  return errcode === SQLITE_CONSTRAINT_UNIQUE || error.message.includes('UNIQUE constraint failed');
}
