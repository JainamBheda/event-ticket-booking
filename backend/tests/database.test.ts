import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inTransaction, openDatabase } from '../src/db/database';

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
