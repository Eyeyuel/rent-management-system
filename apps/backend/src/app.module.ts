import fs from 'node:fs';
import path from 'node:path';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ZodValidationPipe } from 'nestjs-zod';
import pino from 'pino';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { AppTokenGuard } from './common/guards/app-token.guard.js';
import { getBackendConfig } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { RolesGuard } from './modules/auth/roles.guard.js';
import { SessionAuthGuard } from './modules/auth/session-auth.guard.js';
import { BackupModule } from './modules/backup/backup.module.js';
import { BuildingsModule } from './modules/buildings/buildings.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LeasesModule } from './modules/leases/leases.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { TenantsModule } from './modules/tenants/tenants.module.js';
import { UsersModule } from './modules/users/users.module.js';

function createPinoHttpOptions() {
  const config = getBackendConfig();
  const isTest = config.nodeEnv === 'test';
  const isProd = config.nodeEnv === 'production';

  const baseOptions = {
    level: isTest ? 'silent' : isProd ? 'info' : 'debug',
    redact: {
      paths: ['req.headers["x-app-token"]', 'req.headers.authorization'],
      censor: '[REDACTED]',
    },
  };

  if (config.logDir) {
    fs.mkdirSync(config.logDir, { recursive: true });
    const fileStream = pino.destination({
      dest: path.join(config.logDir, 'backend.log'),
      mkdir: true,
      sync: false,
    });
    return {
      ...baseOptions,
      stream: pino.multistream([{ stream: process.stdout }, { stream: fileStream }]),
    };
  }

  if (!isProd && !isTest) {
    return {
      ...baseOptions,
      transport: {
        target: 'pino-pretty',
        options: {
          singleLine: true,
          colorize: true,
        },
      },
    };
  }

  return baseOptions;
}

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: createPinoHttpOptions(),
    }),
    DatabaseModule,
    AuditModule,
    AuthModule,
    UsersModule,
    BuildingsModule,
    TenantsModule,
    LeasesModule,
    FinanceModule,
    BackupModule,
    NotificationsModule,
    HealthModule,
    ReportsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AppTokenGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SessionAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule {}
