import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

describe('loadConfig', () => {
  it('uses sensible development defaults', () => {
    const config = loadConfig({});

    expect(config).toMatchObject({
      port: 4000,
      databasePath: './data/event-booking.db',
      jwtExpiresIn: '1d',
      bcryptRounds: 10,
      corsOrigin: '*',
    });
    expect(config.jwtSecret.length).toBeGreaterThan(0);
  });

  it('reads values from the environment', () => {
    const config = loadConfig({
      PORT: '8080',
      DATABASE_PATH: '/var/data/app.db',
      JWT_SECRET: 'super-secret',
      JWT_EXPIRES_IN: '2h',
      CORS_ORIGIN: 'https://a.example.com, https://b.example.com',
    });

    expect(config).toMatchObject({
      port: 8080,
      databasePath: '/var/data/app.db',
      jwtSecret: 'super-secret',
      jwtExpiresIn: '2h',
      corsOrigin: ['https://a.example.com', 'https://b.example.com'],
    });
  });

  it('serves the built frontend only when STATIC_DIR is set', () => {
    expect(loadConfig({}).staticDir).toBeUndefined();
    expect(loadConfig({ STATIC_DIR: '   ' }).staticDir).toBeUndefined();
    expect(loadConfig({ STATIC_DIR: ' ../frontend/dist ' }).staticDir).toBe('../frontend/dist');
  });

  it('refuses to start in production without a JWT secret', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
  });

  it('rejects a port that is not a number', () => {
    expect(() => loadConfig({ PORT: 'eighty' })).toThrow(/PORT/);
  });

  it('imports real events only when asked, for the configured cities', () => {
    expect(loadConfig({}).importEvents).toEqual({
      onStart: false,
      cities: ['mumbai', 'bengaluru', 'delhi', 'pune'],
      perListing: 3,
    });
    expect(
      loadConfig({ IMPORT_EVENTS_ON_START: 'true', IMPORT_CITIES: ' goa, ,pune ', IMPORT_PER_LISTING: '0' })
        .importEvents,
    ).toEqual({ onStart: true, cities: ['goa', 'pune'], perListing: 1 });
    expect(() => loadConfig({ IMPORT_EVENTS_ON_START: 'maybe' })).toThrow(/IMPORT_EVENTS_ON_START/);
  });
});
