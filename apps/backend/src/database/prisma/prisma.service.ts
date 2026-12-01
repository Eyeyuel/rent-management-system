import path from 'node:path';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { getBackendConfig } from '../../config/env.js';
import { applySqlitePragmas, ensureSqliteConnectionLimit } from '../sqlite/sqlite-pragmas.js';
import { runPrismaMigrateDeploy } from './migration-runner.js';

function resolveEffectiveDatabaseUrl(): string | null {
  const config = getBackendConfig();
  if (config.databaseUrl) {
    return ensureSqliteConnectionLimit(config.databaseUrl);
  }
  if (config.userDataPath) {
    const dbPath = path.join(config.userDataPath, 'database', 'app.db').replace(/\\/g, '/');
    return ensureSqliteConnectionLimit(`file:${dbPath}`);
  }
  return null;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly configured: boolean;

  constructor() {
    const effectiveUrl = resolveEffectiveDatabaseUrl();
    super(
      effectiveUrl
        ? {
            datasources: {
              db: { url: effectiveUrl },
            },
          }
        : undefined,
    );
    this.configured = Boolean(effectiveUrl);
  }

  isConfigured(): boolean {
    return this.configured;
  }

  async onModuleInit(): Promise<void> {
    if (!this.configured) {
      return;
    }

    const config = getBackendConfig();
    const databaseUrl = resolveEffectiveDatabaseUrl()!;

    if (process.env.RUN_MIGRATIONS_ON_BOOT !== 'false') {
      const backupsDir = config.userDataPath
        ? path.join(config.userDataPath, 'backups')
        : undefined;
      const { backupPath } = await runPrismaMigrateDeploy({
        databaseUrl,
        backupsDir,
        prismaSchemaPath: process.env.PRISMA_SCHEMA_PATH,
      });
      if (backupPath) {
        this.logger.log(`Created pre-migration backup at ${backupPath}`);
      }
    }

    await this.$connect();
    const pragmas = await applySqlitePragmas(this);
    this.logger.log(
      `SQLite ready (journal_mode=${pragmas.journalMode}, foreign_keys=${pragmas.foreignKeys}, busy_timeout=${pragmas.busyTimeout})`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.configured) {
      return;
    }
    await this.$disconnect();
  }
}
