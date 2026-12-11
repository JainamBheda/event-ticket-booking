import { describe, expect, it } from 'vitest';
import { makeEvent } from '../test/fixtures';
import { getAvailability } from './eventAvailability';

const now = new Date('2030-01-01T12:00:00.000Z');

describe('getAvailability', () => {
  it('is bookable when the event is in the future and has plenty of seats', () => {
    const availability = getAvailability(makeEvent({ seatsAvailable: 120 }), now);

    expect(availability).toEqual({ bookable: true, status: 'available', label: '120 seats left' });
  });

  it('warns when only a few seats are left', () => {
    expect(getAvailability(makeEvent({ seatsAvailable: 3 }), now)).toEqual({
      bookable: true,
      status: 'few-left',
      label: 'Only 3 left',
    });
    expect(getAvailability(makeEvent({ seatsAvailable: 1 }), now).label).toBe('Only 1 left');
  });

  it('is not bookable when sold out', () => {
    expect(getAvailability(makeEvent({ seatsAvailable: 0 }), now)).toEqual({
      bookable: false,
      status: 'sold-out',
      label: 'Sold out',
    });
  });

  it('is not bookable once the event has started, even with seats left', () => {
    const event = makeEvent({ startsAt: '2030-01-01T12:00:00.000Z', seatsAvailable: 50 });

    expect(getAvailability(event, now)).toEqual({
      bookable: false,
      status: 'started',
      label: 'Event started',
    });
  });

  it('reports a started event as started rather than sold out', () => {
    const event = makeEvent({ startsAt: '2029-12-31T12:00:00.000Z', seatsAvailable: 0 });

    expect(getAvailability(event, now).status).toBe('started');
  });
});
