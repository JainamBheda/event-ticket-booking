import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { inTransaction, openDatabase } from '../src/db/database';
import { MIGRATIONS } from '../src/db/schema';

describe('database', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function tempDbPath(): string {
    const dir = mkdtempSync(join(tmpdir(), 'event-booking-'));
    tempDirs.push(dir);
    return join(dir, 'nested', 'test.db');
  }

  it('creates the users, events and bookings tables', () => {
    const db = openDatabase(':memory:');

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row.name);

    expect(tables).toEqual(expect.arrayContaining(['bookings', 'events', 'users']));
    db.close();
  });

  it('persists data to a file so it survives a restart', () => {
    const path = tempDbPath();
    const first = openDatabase(path);
    first
      .prepare(
        "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Ann', 'ann@example.com', 'x', 'user', '2030-01-01T00:00:00.000Z')",
      )
      .run();
    first.close();

    const second = openDatabase(path);
    const row = second.prepare('SELECT email FROM users').get();

    expect(row?.email).toBe('ann@example.com');
    second.close();
  });

  it('enforces foreign keys', () => {
    const db = openDatabase(':memory:');

    expect(() =>
      db
        .prepare(
          "INSERT INTO bookings (user_id, event_id, tickets, unit_price_cents, total_price_cents, status, booked_at) VALUES (999, 999, 1, 100, 100, 'confirmed', '2030-01-01T00:00:00.000Z')",
        )
        .run(),
    ).toThrow(/FOREIGN KEY/);
    db.close();
  });

  it('rolls back every change in a transaction when the work throws', () => {
    const db = openDatabase(':memory:');

    expect(() =>
      inTransaction(db, () => {
        db.prepare(
          "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Bob', 'bob@example.com', 'x', 'user', '2030-01-01T00:00:00.000Z')",
        ).run();
        throw new Error('boom');
      }),
    ).toThrow('boom');

    const count = db.prepare('SELECT COUNT(*) AS count FROM users').get();
    expect(count?.count).toBe(0);
    db.close();
  });

  it('upgrades a database created before wallets existed, keeping its data', () => {
    const path = tempDbPath();
    mkdirSync(dirname(path), { recursive: true });
    const legacy = new DatabaseSync(path);
    legacy.exec(
      "CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', created_at TEXT NOT NULL)",
    );
    legacy.exec(
      "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Old', 'old@example.com', 'x', 'user', '2029-01-01T00:00:00.000Z')",
    );
    legacy.close();

    const db = openDatabase(path);
    const user = db.prepare('SELECT email, wallet_balance_cents FROM users').get();
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);

    expect(user).toMatchObject({ email: 'old@example.com', wallet_balance_cents: 0 });
    expect(tables).toContain('wallet_transactions');
    db.close();
  });

  it('gives existing events a "General" ticket type and links their bookings to it', () => {
    const path = tempDbPath();
    mkdirSync(dirname(path), { recursive: true });
    const old = new DatabaseSync(path);
    for (const sql of MIGRATIONS.slice(0, 3)) old.exec(sql);
    old.exec('PRAGMA user_version = 3');
    old.exec(
      "INSERT INTO users (name, email, password_hash, created_at) VALUES ('U', 'u@example.com', 'x', '2029-01-01T00:00:00Z')",
    );
    old.exec(
      "INSERT INTO events (code, name, venue, category, starts_at, price_cents, seats_available, created_at, updated_at) VALUES ('OLD-1', 'Old', 'Hall', 'concert', '2030-02-01T10:00:00.000Z', 1500, 40, '2029-01-01', '2029-01-01')",
    );
    old.exec(
      "INSERT INTO bookings (user_id, event_id, tickets, unit_price_cents, total_price_cents, booked_at) VALUES (1, 1, 2, 1500, 3000, '2029-06-01')",
    );
    old.close();

    const db = openDatabase(path);
    const type = db.prepare('SELECT * FROM ticket_types').get();
    const booking = db.prepare('SELECT ticket_type_id, ticket_type_name FROM bookings').get();

    expect(type).toMatchObject({ event_id: 1, name: 'General', price_cents: 1500, seats_available: 40 });
    expect(booking).toEqual({ ticket_type_id: type?.id, ticket_type_name: 'General' });
    db.close();
  });

  it('runs a nested transaction as part of the outer one', () => {
    const db = openDatabase(':memory:');
    const insert = (email: string) =>
      db
        .prepare(
          "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('N', ?, 'x', 'user', 'now')",
        )
        .run(email);

    expect(() =>
      inTransaction(db, () => {
        insert('outer@example.com');
        inTransaction(db, () => insert('inner@example.com'));
        throw new Error('outer fails after inner finished');
      }),
    ).toThrow('outer fails');

    expect(db.prepare('SELECT COUNT(*) AS count FROM users').get()?.count).toBe(0);
    db.close();
  });

  it('commits the transaction and returns the result of the work', () => {
    const db = openDatabase(':memory:');

    const result = inTransaction(db, () => {
      db.prepare(
        "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Cy', 'cy@example.com', 'x', 'user', '2030-01-01T00:00:00.000Z')",
      ).run();
      return 'done';
    });

    expect(result).toBe('done');
    expect(db.prepare('SELECT COUNT(*) AS count FROM users').get()?.count).toBe(1);
    db.close();
  });
});
