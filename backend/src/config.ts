/** Runtime configuration, read from environment variables (see .env.example). */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  databasePath: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptRounds: number;
  /** "*" or a list of allowed browser origins. */
  corsOrigin: string | string[];
  /** Built frontend to serve next to the API (e.g. ../frontend/dist); undefined = API only. */
  staticDir: string | undefined;
  /** Importing real upcoming events from public listings (see src/importers). */
  importEvents: {
    /** Import in the background each time the server starts. */
    onStart: boolean;
    /** City slugs, e.g. ["mumbai", "pune"]. */
    cities: string[];
    /** Most events taken from each listing page. */
    perListing: number;
  };
  /** Where the web app is reachable, for links in tickets and emails (QR codes point here). */
  publicAppUrl: string;
  mail: MailConfig;
}

/** Sending e-tickets. Without an SMTP host, emails are written to `outboxDir` as .eml files instead. */
export interface MailConfig {
  from: string;
  smtp: { host: string; port: number; secure: boolean; user: string | undefined; pass: string | undefined } | null;
  outboxDir: string;
}

/** Ports that Render's free instances block for outgoing traffic (SMTP). */
const RENDER_BLOCKED_SMTP_PORTS = [25, 465, 587];

/**
 * Mistakes in the mail settings that would only show up later, as a failed ticket email.
 * The server logs these at startup so they are found before a customer finds them.
 */
export function mailWarnings(mail: MailConfig, env: NodeJS.ProcessEnv = process.env): string[] {
  const { smtp } = mail;
  if (!smtp) return [];
  const warnings: string[] = [];
  if (!smtp.user) {
    warnings.push('SMTP_HOST is set but SMTP_USER is not, so emails are sent without logging in; most mail services refuse that.');
  } else if (!smtp.pass) {
    warnings.push('SMTP_USER is set but SMTP_PASS is not, so logging in to the mail server will fail.');
  }
  if (env.RENDER && RENDER_BLOCKED_SMTP_PORTS.includes(smtp.port)) {
    warnings.push(
      `Render's free instances block outgoing mail on port ${smtp.port}. If ticket emails time out, ` +
        'set SMTP_PORT=2525 (if your mail service offers it, as Brevo does).',
    );
  }
  return warnings;
}

const DEFAULT_IMPORT_CITIES = ['mumbai', 'bengaluru', 'delhi', 'pune'];

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  if (/^(true|1|yes)$/i.test(value.trim())) return true;
  if (/^(false|0|no)$/i.test(value.trim())) return false;
  throw new Error(`${name} must be true or false, got "${value}"`);
}

function parseList(value: string | undefined, fallback: string[]): string[] {
  const items = (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length === 0 ? fallback : items;
}

const DEV_JWT_SECRET = 'dev-only-insecure-secret-change-me';

function parseInteger(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${name} must be a whole number, got "${value}"`);
  }
  return parsed;
}

function parseUrl(name: string, value: string | undefined, fallback: string): string {
  const raw = value?.trim() || fallback;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('not http(s)');
    return url.toString().replace(/\/$/, '');
  } catch {
    throw new Error(`${name} must be an http(s) URL, got "${raw}"`);
  }
}

function parseOrigins(value: string | undefined): string | string[] {
  const origins = (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length === 0 ? '*' : origins;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret && nodeEnv === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }

  return {
    nodeEnv,
    port: parseInteger('PORT', env.PORT, 4000),
    databasePath: env.DATABASE_PATH?.trim() || './data/event-booking.db',
    jwtSecret: jwtSecret || DEV_JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN?.trim() || '1d',
    bcryptRounds: parseInteger('BCRYPT_ROUNDS', env.BCRYPT_ROUNDS, 10),
    corsOrigin: parseOrigins(env.CORS_ORIGIN),
    staticDir: env.STATIC_DIR?.trim() || undefined,
    importEvents: {
      onStart: parseBoolean('IMPORT_EVENTS_ON_START', env.IMPORT_EVENTS_ON_START, false),
      cities: parseList(env.IMPORT_CITIES, DEFAULT_IMPORT_CITIES),
      perListing: Math.max(1, parseInteger('IMPORT_PER_LISTING', env.IMPORT_PER_LISTING, 3)),
    },
    // Render sets RENDER_EXTERNAL_URL to the service's public address.
    publicAppUrl: parseUrl(
      'PUBLIC_APP_URL',
      env.PUBLIC_APP_URL || env.RENDER_EXTERNAL_URL,
      'http://localhost:5173',
    ),
    mail: {
      from: env.MAIL_FROM?.trim() || 'TicketNest <tickets@ticketnest.example>',
      smtp: env.SMTP_HOST?.trim()
        ? {
            host: env.SMTP_HOST.trim(),
            port: parseInteger('SMTP_PORT', env.SMTP_PORT, 587),
            secure: parseBoolean('SMTP_SECURE', env.SMTP_SECURE, false),
            user: env.SMTP_USER?.trim() || undefined,
            pass: env.SMTP_PASS || undefined,
          }
        : null,
      outboxDir: env.MAIL_OUTBOX_DIR?.trim() || './data/outbox',
    },
  };
}
