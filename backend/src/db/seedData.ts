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
  /** Extra ticket types on top of "General" (which gets `price` and `seats`). */
  extraTypes?: { name: string; price: number; seats: number }[];
  city: string;
  hours: number;
  description: string;
}

/** Fictional events covering every category; one is sold out to show that state in the UI. */
const DEMO_EVENTS: DemoEvent[] = [
  { code: 'SUNSET-FEST', name: 'Sunset Sound Festival', venue: 'Juhu Beach Grounds, Mumbai', category: 'concert', daysFromNow: 6, timeUtc: [12, 30], price: 2499, seats: 300, city: 'Mumbai', hours: 6,
    extraTypes: [{ name: 'VIP lounge', price: 5999, seats: 100 }],
    description: 'Six hours of indie, electronic and folk acts on two stages by the sea, finishing with a sunset headline set. Food trucks and a chill-out zone on site.' },
  { code: 'INDIE-NIGHTS', name: 'Indie Nights: The Lumens Live', venue: 'Blue Frog, Pune', category: 'concert', daysFromNow: 13, timeUtc: [14, 30], price: 1299, seats: 0, city: 'Pune', hours: 3,
    description: 'The Lumens play their new album in full, with support from two local bands. Standing room only.' },
  { code: 'DEVCONF-IN', name: 'DevConf India', venue: 'Bangalore International Exhibition Centre', category: 'conference', daysFromNow: 20, timeUtc: [3, 30], price: 4999, seats: 650, city: 'Bengaluru', hours: 9,
    extraTypes: [{ name: 'Conference + workshop', price: 7999, seats: 100 }],
    description: 'A full day of talks and hands-on labs on cloud, web and AI engineering, with 40 speakers across three tracks. Lunch and coffee included.' },
  { code: 'AI-BUILDERS', name: 'AI Builders Summit', venue: 'Jio World Convention Centre, Mumbai', category: 'conference', daysFromNow: 34, timeUtc: [4, 0], price: 7999, seats: 300, city: 'Mumbai', hours: 8,
    description: 'Founders and engineers share how they ship AI products: case studies, live demos and a startup showcase in the evening.' },
  { code: 'CITY-DERBY', name: 'City Derby: Mumbai Mariners vs Pune Peshwas', venue: 'DY Patil Stadium, Navi Mumbai', category: 'sports', daysFromNow: 9, timeUtc: [13, 0], price: 899, seats: 1000, city: 'Navi Mumbai', hours: 3,
    extraTypes: [
      { name: 'Pavilion', price: 2499, seats: 150 },
      { name: 'Box', price: 6999, seats: 50 },
    ],
    description: 'The season\'s biggest football rivalry under the lights. Gates open two hours before kick-off.' },
  { code: 'HILL-MARATHON', name: 'Western Ghats Half Marathon', venue: 'Lonavala Lake Start Line', category: 'sports', daysFromNow: 27, timeUtc: [0, 30], price: 1500, seats: 8, city: 'Lonavala', hours: 4,
    description: 'A scenic 21 km route through the hills around Lonavala. Includes a timing chip, finisher medal and breakfast.' },
  { code: 'HAMLET-RETOLD', name: 'Hamlet, Retold', venue: 'Prithvi Theatre, Mumbai', category: 'theatre', daysFromNow: 4, timeUtc: [13, 30], price: 750, seats: 120, city: 'Mumbai', hours: 2.5,
    description: 'A modern, bilingual staging of Shakespeare\'s tragedy set in a Mumbai media family. Recommended for ages 12 and up.' },
  { code: 'STANDUP-SAT', name: 'Stand-up Saturday', venue: 'The Habitat, Mumbai', category: 'comedy', daysFromNow: 11, timeUtc: [15, 0], price: 599, seats: 3, city: 'Mumbai', hours: 2,
    description: 'Five comics, five fresh sets. Expect crowd work - front-row seats are at your own risk.' },
  { code: 'POTTERY-101', name: 'Pottery for Beginners', venue: 'Clay Studio, Ahmedabad', category: 'workshop', daysFromNow: 16, timeUtc: [5, 30], price: 1800, seats: 15, city: 'Ahmedabad', hours: 3,
    description: 'Learn to centre clay and throw your first bowls on the wheel. All materials provided; your pieces are fired and ready to collect a week later.' },
];

function addHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * 3_600_000).toISOString();
}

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
    const startsAt = startTime(now, demo.daysFromNow, demo.timeUtc);
    events.create({
      code: demo.code,
      name: demo.name,
      venue: demo.venue,
      category: demo.category,
      startsAt,
      ticketTypes: [
        { name: 'General', priceCents: Math.round(demo.price * 100), seatsAvailable: demo.seats },
        ...(demo.extraTypes ?? []).map((type) => ({
          name: type.name,
          priceCents: Math.round(type.price * 100),
          seatsAvailable: type.seats,
        })),
      ],
      description: demo.description,
      imageUrl: null,
      city: demo.city,
      endsAt: addHours(startsAt, demo.hours),
      source: null,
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
