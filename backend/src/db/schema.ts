import { EVENT_CATEGORIES } from '../domain/event';

const categoryList = EVENT_CATEGORIES.map((category) => `'${category}'`).join(', ');

/**
 * Database schema. Every statement is idempotent so it can run on each start-up.
 *
 * Notes:
 * - Dates are stored as ISO 8601 UTC strings, which sort and compare correctly as text.
 * - Money is stored as integer cents to avoid floating-point rounding errors.
 * - Bookings copy the ticket price at booking time, so later price changes don't rewrite history.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  code            TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name            TEXT    NOT NULL,
  venue           TEXT    NOT NULL,
  category        TEXT    NOT NULL CHECK (category IN (${categoryList})),
  starts_at       TEXT    NOT NULL,
  price_cents     INTEGER NOT NULL CHECK (price_cents >= 0),
  seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
  created_at      TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_starts_at ON events (starts_at);

CREATE TABLE IF NOT EXISTS bookings (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id           INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  event_id          INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  tickets           INTEGER NOT NULL CHECK (tickets >= 1),
  unit_price_cents  INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  total_price_cents INTEGER NOT NULL CHECK (total_price_cents >= 0),
  status            TEXT    NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at         TEXT    NOT NULL,
  cancelled_at      TEXT
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_event_id ON bookings (event_id);
`;
