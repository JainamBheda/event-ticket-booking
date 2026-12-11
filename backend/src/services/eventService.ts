import type { Clock } from '../clock';
import { isUniqueConstraintError } from '../db/sqliteErrors';
import type { Event } from '../domain/event';
import { ConflictError, ValidationError } from '../errors';
import type { CreateEventInput } from '../http/validation/eventSchemas';
import type { EventRepository } from '../repositories/eventRepository';

/** Event management and browsing. Enforces the unique-code and future-date rules. */
export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
  ) {}

  listUpcoming(): Event[] {
    return this.events.findUpcoming(this.clock.now().toISOString());
  }

  create(input: CreateEventInput): Event {
    this.assertStartsInFuture(input.startsAt);
    this.assertCodeAvailable(input.code);

    const now = this.clock.now().toISOString();
    return this.withUniqueCodeGuard(input.code, () =>
      this.events.create({ ...input, createdAt: now, updatedAt: now }),
    );
  }

  private assertStartsInFuture(startsAt: string): void {
    if (new Date(startsAt) <= this.clock.now()) {
      const message = 'Start time must be in the future';
      throw new ValidationError(message, [{ field: 'startsAt', message }]);
    }
  }

  /** Rejects `code` if another event (other than `exceptEventId`) already uses it. */
  private assertCodeAvailable(code: string, exceptEventId?: number): void {
    const existing = this.events.findByCode(code);
    if (existing && existing.id !== exceptEventId) throw codeTaken(code);
  }

  /** The UNIQUE constraint is the final guard if two requests race for the same code. */
  private withUniqueCodeGuard<T>(code: string, write: () => T): T {
    try {
      return write();
    } catch (error) {
      if (isUniqueConstraintError(error)) throw codeTaken(code);
      throw error;
    }
  }
}

function codeTaken(code: string): ConflictError {
  return new ConflictError(`An event with code "${code}" already exists`, 'EVENT_CODE_TAKEN');
}
