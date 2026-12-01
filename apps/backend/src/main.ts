import type { AddressInfo } from 'node:net';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_HEADERS } from '@rent/shared-config';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { getBackendConfig } from './config/env.js';
import { configureBackendSecurity } from './config/security-middleware.js';

const ALLOWED_DEV_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin || origin === 'null') {
    return true;
  }
  if (origin.startsWith('file://')) {
    return true;
  }
  return ALLOWED_DEV_ORIGINS.has(origin);
}

async function bootstrap(): Promise<void> {
  const config = getBackendConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  configureBackendSecurity(app);
  const logger = app.get(Logger);
  app.useLogger(logger);
  app.enableShutdownHooks();

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    allowedHeaders: ['Content-Type', 'Authorization', API_HEADERS.appToken, API_HEADERS.locale],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  let shuttingDown = false;
  const shutdown = async (reason: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.log(`Shutting down backend (${reason})`, 'Bootstrap');
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      logger.error(error, 'Error during backend shutdown', 'Bootstrap');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('disconnect', () => {
    void shutdown('IPC disconnect');
  });
  process.on('message', (message: unknown) => {
    if (
      message === 'shutdown' ||
      (typeof message === 'object' &&
        message !== null &&
        'type' in message &&
        (message as { type: unknown }).type === 'shutdown')
    ) {
      void shutdown('IPC shutdown');
    }
  });

  const server = await app.listen(config.port, config.host);
  const address = server.address() as AddressInfo | string | null;
  const boundPort = typeof address === 'object' && address !== null ? address.port : config.port;

  logger.log(`Backend listening on http://${config.host}:${boundPort}`, 'Bootstrap');

  if (typeof process.send === 'function') {
    process.send({ type: 'ready', port: boundPort });
  }
}

await bootstrap();
