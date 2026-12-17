/**
 * CLI: `npm run import:events` - imports real upcoming events from District (district.in) into the database.
 * Cities come from IMPORT_CITIES (e.g. "mumbai,pune"); IMPORT_PER_LISTING caps events per category page.
 */
import { loadConfig } from '../config';
import { importRealEvents } from '../importers/importRealEvents';
import { openDatabase } from './database';

async function main(): Promise<void> {
  const config = loadConfig();
  const db = openDatabase(config.databasePath);
  try {
    console.log(`Importing events for ${config.importEvents.cities.join(', ')} into ${config.databasePath}...`);
    await importRealEvents(db, config.importEvents);
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  console.error('Import failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
