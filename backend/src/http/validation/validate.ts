import type { z } from 'zod';
import { ValidationError } from '../../errors';

/** Parses a route id parameter such as `/api/events/42`; rejects anything but a positive whole number. */
export function parseId(value: unknown, label = 'Id'): number {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ValidationError(`${label} must be a positive whole number`);
  }
  return id;
}

export interface FieldError {
  field: string;
  message: string;
}

/**
 * Validates `input` against `schema` and returns the parsed (typed, normalised) value.
 * On failure throws a ValidationError listing every invalid field, e.g.
 *   { field: "email", message: "Email must be a valid email address" }
 */
export function parseOrThrow<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const details: FieldError[] = result.error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
  }));
  throw new ValidationError(details.map((detail) => detail.message).join('; '), details);
}
