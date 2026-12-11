/**
 * CLI: `npm run seed` - creates the admin account (from ADMIN_* variables) and demo events.
 */
import { loadConfig } from '../config';
import { openDatabase } from './database';
import { seedDatabase } from './seedData';

async function main(): Promise<void> {
  const config = loadConfig();
  const password = process.env.ADMIN_PASSWORD;
  if (!password && config.nodeEnv === 'production') {
    throw new Error('ADMIN_PASSWORD must be set in production');
  }

  const admin = {
    name: process.env.ADMIN_NAME ?? 'Admin',
    email: process.env.ADMIN_EMAIL ?? 'admin@example.com',
    password: password ?? 'Admin@12345',
  };

  const db = openDatabase(config.databasePath);
  try {
    const summary = await seedDatabase(db, {
      admin,
      bcryptRounds: config.bcryptRounds,
      now: new Date(),
    });
    console.log(
      `Seeded ${config.databasePath}: admin ${summary.adminCreated ? 'created' : 'already present'} ` +
        `(${admin.email}), ${summary.eventsCreated} demo event(s) added.`,
    );
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  console.error('Seeding failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
