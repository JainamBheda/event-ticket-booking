/**
 * Source of the current time. Injected wherever a business rule depends on "now"
 * (past events, cancellation cut-off, timestamps) so tests can control time.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
