import { describe, expect, it } from 'vitest';
import { loadConfig, mailWarnings } from '../src/config';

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

  it('links tickets to the public app address, falling back to the one Render provides', () => {
    expect(loadConfig({}).publicAppUrl).toBe('http://localhost:5173');
    expect(loadConfig({ RENDER_EXTERNAL_URL: 'https://ticketnest.onrender.com' }).publicAppUrl).toBe(
      'https://ticketnest.onrender.com',
    );
    expect(
      loadConfig({ PUBLIC_APP_URL: 'https://tickets.example.com/', RENDER_EXTERNAL_URL: 'https://x.onrender.com' })
        .publicAppUrl,
    ).toBe('https://tickets.example.com');
    expect(() => loadConfig({ PUBLIC_APP_URL: 'ftp://example.com' })).toThrow(/PUBLIC_APP_URL/);
    expect(() => loadConfig({ PUBLIC_APP_URL: 'not a url' })).toThrow(/PUBLIC_APP_URL/);
  });

  it('keeps emails in a local outbox unless SMTP is configured', () => {
    expect(loadConfig({}).mail).toEqual({
      from: 'TicketNest <tickets@ticketnest.example>',
      smtp: null,
      outboxDir: './data/outbox',
    });
    expect(
      loadConfig({
        SMTP_HOST: ' smtp.example.com ',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'apikey',
        SMTP_PASS: 's3cret',
        MAIL_FROM: 'Tickets <tickets@example.com>',
      }).mail,
    ).toEqual({
      from: 'Tickets <tickets@example.com>',
      smtp: { host: 'smtp.example.com', port: 465, secure: true, user: 'apikey', pass: 's3cret' },
      outboxDir: './data/outbox',
    });
    expect(loadConfig({ SMTP_HOST: 'smtp.example.com' }).mail.smtp).toMatchObject({ port: 587, secure: false });
  });

  describe('mailWarnings', () => {
    const smtp = (env: Record<string, string>) => loadConfig({ SMTP_HOST: 'smtp-relay.brevo.com', ...env }).mail;

    it('has nothing to say when mail stays local or SMTP is fully set up', () => {
      expect(mailWarnings(loadConfig({}).mail, {})).toEqual([]);
      expect(mailWarnings(smtp({ SMTP_USER: 'me', SMTP_PASS: 'key', SMTP_PORT: '2525' }), { RENDER: 'true' })).toEqual([]);
    });

    it('warns when the SMTP login or password is missing', () => {
      expect(mailWarnings(smtp({ SMTP_PASS: 'key' }), {})).toEqual([expect.stringContaining('SMTP_USER is not')]);
      expect(mailWarnings(smtp({ SMTP_USER: 'me' }), {})).toEqual([expect.stringContaining('SMTP_PASS is not')]);
    });

    it("warns on Render when the port is one that Render's free instances block", () => {
      const ok = { SMTP_USER: 'me', SMTP_PASS: 'key' };

      expect(mailWarnings(smtp(ok), { RENDER: 'true' })).toEqual([expect.stringContaining('SMTP_PORT=2525')]);
      expect(mailWarnings(smtp({ ...ok, SMTP_PORT: '465' }), { RENDER: 'true' })).toEqual([expect.stringContaining('port 465')]);
      expect(mailWarnings(smtp(ok), {})).toEqual([]);
    });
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
