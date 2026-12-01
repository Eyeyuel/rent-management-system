import crypto from 'node:crypto';

export interface BackendEnvConfig {
  nodeEnv: string;
  host: string;
  port: number;
  apiToken: string;
  userDataPath: string;
  databaseUrl: string;
  logDir: string;
  authMaxFailedAttempts: number;
  authLockoutWindowMs: number;
}

const DEFAULT_AUTH_MAX_FAILED_ATTEMPTS = 5;
const DEFAULT_AUTH_LOCKOUT_WINDOW_MS = 5 * 60 * 1000;

let cachedConfig: BackendEnvConfig | null = null;

function parsePositiveInt(rawValue: string | undefined, fallback: number, name: string): number {
  if (!rawValue?.trim()) {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid ${name} environment variable: "${rawValue}"`);
  }
  return parsed;
}

export function getBackendConfig(): BackendEnvConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const rawPort = process.env.PORT ?? '0';
  const parsedPort = Number(rawPort);

  if (!Number.isInteger(parsedPort) || parsedPort < 0 || parsedPort > 65535) {
    throw new Error(`Invalid PORT environment variable: "${rawPort}"`);
  }

  const providedToken = process.env.API_TOKEN?.trim();
  if (providedToken && nodeEnv === 'production' && providedToken.length < 32) {
    throw new Error('API_TOKEN must be at least 32 characters in production mode');
  }

  const apiToken = providedToken || crypto.randomBytes(32).toString('hex');

  cachedConfig = {
    nodeEnv,
    host: '127.0.0.1',
    port: parsedPort,
    apiToken,
    userDataPath: process.env.USER_DATA_PATH ?? '',
    databaseUrl: process.env.DATABASE_URL ?? '',
    logDir: process.env.LOG_DIR ?? '',
    authMaxFailedAttempts: parsePositiveInt(
      process.env.AUTH_MAX_FAILED_ATTEMPTS,
      DEFAULT_AUTH_MAX_FAILED_ATTEMPTS,
      'AUTH_MAX_FAILED_ATTEMPTS',
    ),
    authLockoutWindowMs: parsePositiveInt(
      process.env.AUTH_LOCKOUT_WINDOW_MS,
      DEFAULT_AUTH_LOCKOUT_WINDOW_MS,
      'AUTH_LOCKOUT_WINDOW_MS',
    ),
  };

  return cachedConfig;
}

export function resetBackendConfigForTests(): void {
  cachedConfig = null;
}
