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
  };
}
