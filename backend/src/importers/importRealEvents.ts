import type { AppConfig } from '../config';
import type { Database } from '../db/database';
import { districtSource } from './district';
import { importEvents, type ImportSummary } from './eventImporter';
import { fetchText } from './http';

/** One request per second: plenty for a demo, and gentle on the site. */
const DELAY_BETWEEN_REQUESTS_MS = 1000;

/** Imports real upcoming events from District for the configured cities. */
export function importRealEvents(
  db: Database,
  settings: AppConfig['importEvents'],
  log: (message: string) => void = console.log,
): Promise<ImportSummary> {
  return importEvents(db, {
    site: districtSource,
    cities: settings.cities,
    perListing: settings.perListing,
    fetchText,
    now: () => new Date(),
    delayMs: DELAY_BETWEEN_REQUESTS_MS,
    log,
  });
}
