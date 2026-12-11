import type { Database } from '../db/database';
import type { Role, User } from '../domain/user';

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: string;
}

/** Persistence operations for users. Services depend on this interface, not on SQLite. */
export interface UserRepository {
  findById(id: number): User | undefined;
  findByEmail(email: string): User | undefined;
  create(user: NewUser): User;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  created_at: string;
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}

export class SqliteUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  findById(id: number): User | undefined {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
    return row ? toUser(row) : undefined;
  }

  findByEmail(email: string): User | undefined {
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
      | UserRow
      | undefined;
    return row ? toUser(row) : undefined;
  }

  create(user: NewUser): User {
    const result = this.db
      .prepare(
        'INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(user.name, user.email, user.passwordHash, user.role, user.createdAt);
    return { id: Number(result.lastInsertRowid), ...user };
  }
}
