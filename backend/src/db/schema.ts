import { EVENT_CATEGORIES } from '../domain/event';

const categoryList = EVENT_CATEGORIES.map((category) => `'${category}'`).join(', ');

/**
 * Version 1: users, events and bookings. Idempotent (IF NOT EXISTS), so it is also safe on
 * databases created before schema versions were tracked.
 *
 * Notes:
 * - Dates are stored as ISO 8601 UTC strings, which sort and compare correctly as text.
 * - Money is stored as integer cents to avoid floating-point rounding errors.
 * - Bookings copy the ticket price at booking time, so later price changes don't rewrite history.
 */
const BASE_SCHEMA = `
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

/**
 * Version 2: the demo wallet.
 * - Each user has a balance (cents, never negative).
 * - Every movement of money is an append-only ledger entry with the balance after it.
 *   amount_cents is signed from the user's point of view: + top-up/refund, - payment.
 * - The description is a snapshot ("Payment for 2 x Rock Night"), so history survives
 *   even if the event or booking is later deleted (booking_id becomes NULL).
 */
const WALLET_SCHEMA = `
ALTER TABLE users ADD COLUMN wallet_balance_cents INTEGER NOT NULL DEFAULT 0
  CHECK (wallet_balance_cents >= 0);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  booking_id          INTEGER REFERENCES bookings (id) ON DELETE SET NULL,
  type                TEXT    NOT NULL CHECK (type IN ('top_up', 'payment', 'refund')),
  amount_cents        INTEGER NOT NULL,
  balance_after_cents INTEGER NOT NULL CHECK (balance_after_cents >= 0),
  description         TEXT    NOT NULL,
  created_at          TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_id ON wallet_transactions (user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_booking_id ON wallet_transactions (booking_id);
`;

/**
 * Version 3: richer event details for discovery, and events imported from real listings.
 * - description, poster image, city and end time are optional (admins and the importer fill them in).
 * - source_name/source_url record where an imported event was listed; the URL is unique, so importing
 *   the same listing again updates the event instead of duplicating it.
 */
const EVENT_DETAILS_SCHEMA = `
ALTER TABLE events ADD COLUMN description TEXT;
ALTER TABLE events ADD COLUMN image_url TEXT;
ALTER TABLE events ADD COLUMN city TEXT;
ALTER TABLE events ADD COLUMN ends_at TEXT;
ALTER TABLE events ADD COLUMN source_name TEXT;
ALTER TABLE events ADD COLUMN source_url TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_events_source_url ON events (source_url);
CREATE INDEX IF NOT EXISTS idx_events_city ON events (city COLLATE NOCASE);
`;

/**
 * Version 4: ticket types (e.g. Silver / Gold / VIP), each with its own price and seats.
 * - Every existing event gets one "General" type holding its price and seats.
 * - events.price_cents and events.seats_available stay as totals kept in step with the types
 *   (cheapest price, seats left across types), so listing and filtering by price stay simple.
 * - Bookings record their type, and a copy of its name so history survives renames.
 */
const TICKET_TYPES_SCHEMA = `
CREATE TABLE IF NOT EXISTS ticket_types (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id        INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  name            TEXT    NOT NULL,
  price_cents     INTEGER NOT NULL CHECK (price_cents >= 0),
  seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
  position        INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_ticket_types_event_id ON ticket_types (event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_types_event_name ON ticket_types (event_id, name COLLATE NOCASE);

INSERT INTO ticket_types (event_id, name, price_cents, seats_available, position)
  SELECT id, 'General', price_cents, seats_available, 0 FROM events;

ALTER TABLE bookings ADD COLUMN ticket_type_id INTEGER REFERENCES ticket_types (id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN ticket_type_name TEXT;

UPDATE bookings
   SET ticket_type_id = (SELECT t.id FROM ticket_types t WHERE t.event_id = bookings.event_id),
       ticket_type_name = 'General';
`;

/**
 * Version 5: seat holds. Choosing tickets takes the seats from their ticket type for a few minutes
 * while the customer pays; paying turns the hold into a booking, and unpaid holds give the seats back.
 * Holds are kept with their outcome so a late payment gets a clear "expired" answer.
 */
const SEAT_HOLDS_SCHEMA = `
CREATE TABLE IF NOT EXISTS seat_holds (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  event_id         INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  ticket_type_id   INTEGER NOT NULL REFERENCES ticket_types (id) ON DELETE CASCADE,
  tickets          INTEGER NOT NULL CHECK (tickets > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  status           TEXT    NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active', 'confirmed', 'released', 'expired')),
  booking_id       INTEGER REFERENCES bookings (id) ON DELETE SET NULL,
  created_at       TEXT    NOT NULL,
  expires_at       TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_seat_holds_active ON seat_holds (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_seat_holds_user_event ON seat_holds (user_id, event_id, status);
`;

/**
 * Ordered schema migrations. The database's `PRAGMA user_version` records how many have
 * been applied, so existing database files are upgraded in place on start-up.
 * Never edit a released migration - append a new one.
 */
export const MIGRATIONS: readonly string[] = [
  BASE_SCHEMA,
  WALLET_SCHEMA,
  EVENT_DETAILS_SCHEMA,
  TICKET_TYPES_SCHEMA,
  SEAT_HOLDS_SCHEMA,
];
