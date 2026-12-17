import type { Clock } from '../clock';
import { isUniqueConstraintError } from '../db/sqliteErrors';
import type { TransactionRunner } from '../db/transaction';
import { MAX_TICKET_TYPES, type Event, type TicketType } from '../domain/event';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import type { CreateEventInput, TicketTypeChange, UpdateEventInput } from '../http/validation/eventSchemas';
import type { CityCount, EventRepository, EventSearchCriteria } from '../repositories/eventRepository';

/**
 * Something that must happen, inside the same transaction, just before an event is deleted
 * (e.g. refunding its bookings). New behaviour plugs in here without changing EventService.
 */
export interface EventDeletionHook {
  beforeEventDeleted(event: Event): void;
}

/** Event management and browsing. Enforces the unique-code and future-date rules. */
export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
    private readonly transaction: TransactionRunner = (work) => work(),
    private readonly deletionHooks: EventDeletionHook[] = [],
  ) {}

  /** All events that have not started yet, soonest first. */
  listUpcoming(): Event[] {
    return this.search({});
  }

  /** Upcoming events matching every given filter. Past events are never returned. */
  search(filters: EventSearchCriteria): Event[] {
    return this.events.searchUpcoming(filters, this.clock.now().toISOString());
  }

  /** Cities with upcoming events, busiest first (for browsing by city). */
  upcomingCities(): CityCount[] {
    return this.events.upcomingCities(this.clock.now().toISOString());
  }

  /** One event by id, including past ones (a booking can link to an event that has happened). */
  get(id: number): Event {
    return this.getOrThrow(id);
  }

  create(input: CreateEventInput): Event {
    this.assertStartsInFuture(input.startsAt);
    this.assertEndsAfterStart(input.startsAt, input.endsAt);
    this.assertCodeAvailable(input.code);

    const now = this.clock.now().toISOString();
    return this.withUniqueCodeGuard(input.code, () =>
      this.events.create({ ...input, source: null, createdAt: now, updatedAt: now }),
    );
  }

  /** Updates details and ticket types together: if any part is refused, nothing changes. */
  update(id: number, changes: UpdateEventInput): Event {
    return this.transaction(() => {
      const existing = this.getOrThrow(id);
      if (changes.startsAt !== undefined) this.assertStartsInFuture(changes.startsAt);
      this.assertEndsAfterStart(
        changes.startsAt ?? existing.startsAt,
        changes.endsAt === undefined ? existing.endsAt : changes.endsAt,
      );
      if (changes.code !== undefined) this.assertCodeAvailable(changes.code, id);

      const { priceCents, ticketTypes, ...details } = changes;
      if (priceCents !== undefined) this.repriceOnlyTicketType(existing, priceCents);
      if (ticketTypes) this.applyTicketTypeChanges(existing, ticketTypes);

      const updatedAt = this.clock.now().toISOString();
      const codeAfterUpdate = changes.code ?? existing.code;
      const updated = this.withUniqueCodeGuard(codeAfterUpdate, () =>
        this.events.update(id, { ...details, updatedAt }),
      );
      // The event can only vanish here if it was deleted concurrently.
      if (!updated) throw eventNotFound();
      return updated;
    });
  }

  /** Deletes an event (its bookings go with it) after running the deletion hooks, atomically. */
  delete(id: number): void {
    this.transaction(() => {
      const event = this.getOrThrow(id);
      for (const hook of this.deletionHooks) hook.beforeEventDeleted(event);
      if (!this.events.delete(id)) throw eventNotFound();
    });
  }

  /**
   * Adds `seats` (a whole number >= 1) to one of the event's ticket types, e.g. when a bigger venue is
   * opened up. The type can be left out when the event has only one.
   */
  addSeats(id: number, seats: number, ticketTypeId?: number): Event {
    const event = this.getOrThrow(id);
    const type = pickTicketType(event, ticketTypeId, 'Choose which ticket type gets the seats (ticketTypeId)');
    if (!this.events.increaseSeats(type.id, seats)) throw eventNotFound();
    return this.getOrThrow(id);
  }

  /** `price` on its own is a shortcut for events with a single ticket type. */
  private repriceOnlyTicketType(event: Event, priceCents: number): void {
    if (event.ticketTypes.length !== 1) {
      const message = 'This event has several ticket types: change their prices under ticketTypes';
      throw new ValidationError(message, [{ field: 'price', message }]);
    }
    this.events.updateTicketType(event.ticketTypes[0].id, { priceCents });
  }

  private applyTicketTypeChanges(event: Event, changes: TicketTypeChange[]): void {
    const names = new Map(event.ticketTypes.map((type) => [type.id, type.name]));
    for (const change of changes) {
      if (change.id !== undefined && !names.has(change.id)) {
        const message = `Ticket type ${change.id} does not belong to this event`;
        throw new ValidationError(message, [{ field: 'ticketTypes', message }]);
      }
    }
    const added = changes.filter((change) => change.id === undefined);
    for (const change of changes) if (change.id !== undefined) names.set(change.id, change.name);
    const finalNames = [...names.values(), ...added.map((change) => change.name)];

    if (finalNames.length > MAX_TICKET_TYPES) {
      const message = `An event can have at most ${MAX_TICKET_TYPES} ticket types`;
      throw new ValidationError(message, [{ field: 'ticketTypes', message }]);
    }
    if (new Set(finalNames.map((name) => name.toLowerCase())).size !== finalNames.length) {
      const message = 'Each ticket type needs a different name';
      throw new ValidationError(message, [{ field: 'ticketTypes', message }]);
    }

    for (const change of changes) {
      if (change.id !== undefined) {
        this.events.updateTicketType(change.id, { name: change.name, priceCents: change.priceCents });
      } else {
        this.events.addTicketType(event.id, {
          name: change.name,
          priceCents: change.priceCents,
          seatsAvailable: change.seatsAvailable ?? 0,
        });
      }
    }
  }

  private getOrThrow(id: number): Event {
    const event = this.events.findById(id);
    if (!event) throw eventNotFound();
    return event;
  }

  private assertStartsInFuture(startsAt: string): void {
    if (new Date(startsAt) <= this.clock.now()) {
      const message = 'Start time must be in the future';
      throw new ValidationError(message, [{ field: 'startsAt', message }]);
    }
  }

  private assertEndsAfterStart(startsAt: string, endsAt: string | null | undefined): void {
    if (endsAt && new Date(endsAt) <= new Date(startsAt)) {
      const message = 'End time must be after the start time';
      throw new ValidationError(message, [{ field: 'endsAt', message }]);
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

/**
 * The ticket type with `ticketTypeId`, or the event's only type when the id is left out.
 * Throws 400 when the id is needed (several types) and 404 when it isn't one of the event's.
 */
export function pickTicketType(event: Event, ticketTypeId: number | undefined, whenMissing: string): TicketType {
  if (ticketTypeId === undefined) {
    if (event.ticketTypes.length === 1) return event.ticketTypes[0];
    throw new ValidationError(whenMissing, [{ field: 'ticketTypeId', message: whenMissing }], 'TICKET_TYPE_REQUIRED');
  }
  const type = event.ticketTypes.find((candidate) => candidate.id === ticketTypeId);
  if (!type) throw new NotFoundError('That ticket type is not available for this event', 'TICKET_TYPE_NOT_FOUND');
  return type;
}

export function eventNotFound(): NotFoundError {
  return new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
}

function codeTaken(code: string): ConflictError {
  return new ConflictError(`An event with code "${code}" already exists`, 'EVENT_CODE_TAKEN');
}
