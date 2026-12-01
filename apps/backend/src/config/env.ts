import crypto from 'node:crypto';

export interface BackendEnvConfig {
  nodeEnv: string;
  host: string;
  port: number;
  apiToken: string;
  userDataPath: string;
  databaseUrl: string;
  logDir: string;
}

let cachedConfig: BackendEnvConfig | null = null;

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

  const apiToken = process.env.API_TOKEN?.trim() || crypto.randomBytes(32).toString('hex');

  cachedConfig = {
    nodeEnv,
    host: '127.0.0.1',
    port: parsedPort,
    apiToken,
    userDataPath: process.env.USER_DATA_PATH ?? '',
    databaseUrl: process.env.DATABASE_URL ?? '',
    logDir: process.env.LOG_DIR ?? '',
  };

  return cachedConfig;
}

export function resetBackendConfigForTests(): void {
  cachedConfig = null;
}
