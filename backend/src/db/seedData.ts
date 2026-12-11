import bcrypt from 'bcryptjs';
import type { EventCategory } from '../domain/event';
import { SqliteEventRepository } from '../repositories/eventRepository';
import { SqliteUserRepository } from '../repositories/userRepository';
import type { Database } from './database';

export interface SeedOptions {
  admin: { name: string; email: string; password: string };
  bcryptRounds: number;
  /** Demo events are scheduled relative to this moment so they are always upcoming. */
  now: Date;
}

export interface SeedSummary {
  adminCreated: boolean;
  eventsCreated: number;
}

interface DemoEvent {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  daysFromNow: number;
  /** Start time in UTC, as [hours, minutes]. */
  timeUtc: [number, number];
  price: number;
  seats: number;
}

/** Fictional events covering every category; one is sold out to show that state in the UI. */
const DEMO_EVENTS: DemoEvent[] = [
  { code: 'SUNSET-FEST', name: 'Sunset Sound Festival', venue: 'Juhu Beach Grounds, Mumbai', category: 'concert', daysFromNow: 6, timeUtc: [12, 30], price: 2499, seats: 400 },
  { code: 'INDIE-NIGHTS', name: 'Indie Nights: The Lumens Live', venue: 'Blue Frog, Pune', category: 'concert', daysFromNow: 13, timeUtc: [14, 30], price: 1299, seats: 0 },
  { code: 'DEVCONF-IN', name: 'DevConf India', venue: 'Bangalore International Exhibition Centre', category: 'conference', daysFromNow: 20, timeUtc: [3, 30], price: 4999, seats: 750 },
  { code: 'AI-BUILDERS', name: 'AI Builders Summit', venue: 'Jio World Convention Centre, Mumbai', category: 'conference', daysFromNow: 34, timeUtc: [4, 0], price: 7999, seats: 300 },
  { code: 'CITY-DERBY', name: 'City Derby: Mumbai Mariners vs Pune Peshwas', venue: 'DY Patil Stadium, Navi Mumbai', category: 'sports', daysFromNow: 9, timeUtc: [13, 0], price: 899, seats: 1200 },
  { code: 'HILL-MARATHON', name: 'Western Ghats Half Marathon', venue: 'Lonavala Lake Start Line', category: 'sports', daysFromNow: 27, timeUtc: [0, 30], price: 1500, seats: 8 },
  { code: 'HAMLET-RETOLD', name: 'Hamlet, Retold', venue: 'Prithvi Theatre, Mumbai', category: 'theatre', daysFromNow: 4, timeUtc: [13, 30], price: 750, seats: 120 },
  { code: 'STANDUP-SAT', name: 'Stand-up Saturday', venue: 'The Habitat, Mumbai', category: 'comedy', daysFromNow: 11, timeUtc: [15, 0], price: 599, seats: 3 },
  { code: 'POTTERY-101', name: 'Pottery for Beginners', venue: 'Clay Studio, Ahmedabad', category: 'workshop', daysFromNow: 16, timeUtc: [5, 30], price: 1800, seats: 15 },
];

function startTime(now: Date, daysFromNow: number, [hours, minutes]: [number, number]): string {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  date.setUTCHours(hours, minutes, 0, 0);
  return date.toISOString();
}

/** Ensures the admin account exists with the admin role. Returns true if it was created. */
async function ensureAdmin(db: Database, options: SeedOptions): Promise<boolean> {
  const users = new SqliteUserRepository(db);
  const email = options.admin.email.trim().toLowerCase();
  const existing = users.findByEmail(email);

  if (existing) {
    if (existing.role !== 'admin') {
      db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
    }
    return false;
  }

  users.create({
    name: options.admin.name,
    email,
    passwordHash: await bcrypt.hash(options.admin.password, options.bcryptRounds),
    role: 'admin',
    createdAt: options.now.toISOString(),
  });
  return true;
}

/** Adds the demo events whose codes are not taken yet. Returns how many were added. */
function addDemoEvents(db: Database, now: Date): number {
  const events = new SqliteEventRepository(db);
  const timestamp = now.toISOString();
  let created = 0;

  for (const demo of DEMO_EVENTS) {
    if (events.findByCode(demo.code)) continue;
    events.create({
      code: demo.code,
      name: demo.name,
      venue: demo.venue,
      category: demo.category,
      startsAt: startTime(now, demo.daysFromNow, demo.timeUtc),
      priceCents: Math.round(demo.price * 100),
      seatsAvailable: demo.seats,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    created += 1;
  }
  return created;
}

/** Idempotent seed: an admin account plus a set of upcoming demo events. */
export async function seedDatabase(db: Database, options: SeedOptions): Promise<SeedSummary> {
  const adminCreated = await ensureAdmin(db, options);
  const eventsCreated = addDemoEvents(db, options.now);
  return { adminCreated, eventsCreated };
}
