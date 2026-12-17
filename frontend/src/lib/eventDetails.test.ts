import { describe, expect, it } from 'vitest';
import { formatSchedule, mapsUrl, venueWithCity } from './eventDetails';
import { formatDateTime, formatTime } from './format';

describe('venueWithCity', () => {
  it('adds the city unless the venue already names it', () => {
    expect(venueWithCity({ venue: 'MMRDA Grounds', city: 'Mumbai' })).toBe('MMRDA Grounds, Mumbai');
    expect(venueWithCity({ venue: 'Prithvi Theatre, Mumbai', city: 'mumbai' })).toBe('Prithvi Theatre, Mumbai');
    expect(venueWithCity({ venue: 'City Arena', city: null })).toBe('City Arena');
  });
});

describe('mapsUrl', () => {
  it('searches Google Maps for the venue and city', () => {
    expect(mapsUrl({ venue: 'NSCI Dome & Hall', city: 'Mumbai' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=NSCI%20Dome%20%26%20Hall%2C%20Mumbai',
    );
  });
});

describe('formatSchedule', () => {
  const start = '2030-02-01T13:30:00.000Z';

  it('shows only the start when there is no end time', () => {
    expect(formatSchedule({ startsAt: start, endsAt: null })).toBe(formatDateTime(start));
  });

  it('shows just the end time for a same-day event, and the full end date otherwise', () => {
    const sameDay = '2030-02-01T15:00:00.000Z';
    const nextWeek = '2030-02-08T15:00:00.000Z';

    expect(formatSchedule({ startsAt: start, endsAt: sameDay })).toBe(`${formatDateTime(start)} - ${formatTime(sameDay)}`);
    expect(formatSchedule({ startsAt: start, endsAt: nextWeek })).toBe(
      `${formatDateTime(start)} - ${formatDateTime(nextWeek)}`,
    );
  });
});
