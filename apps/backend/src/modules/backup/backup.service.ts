import { copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { BackupFileEntry, BackupResult, RestoreResult } from '@rent/shared-types';
import { formatLocalDateTimeStamp } from '@rent/shared-utils';
import { getBackendConfig } from '../../config/env.js';
import {
  extractSqliteFilePath,
  runPrismaMigrateDeploy,
} from '../../database/prisma/migration-runner.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { applySqlitePragmas } from '../../database/sqlite/sqlite-pragmas.js';
import { AuditService } from '../audit/audit.service.js';

function escapeSqlStringLiteral(value: string): string {
  return value.replaceAll("'", "''");
}

@Injectable()
export class BackupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private resolveBackupsDir(): string {
    const config = getBackendConfig();
    if (config.userDataPath) {
      return path.join(config.userDataPath, 'backups');
    }
    return path.join(os.tmpdir(), 'rent-management-backups');
  }

  private resolveLiveDbPath(): { dbPath: string; databaseUrl: string } {
    const config = getBackendConfig();
    const databaseUrl =
      config.databaseUrl ||
      (config.userDataPath
        ? `file:${path.join(config.userDataPath, 'database', 'app.db').replace(/\\/g, '/')}?connection_limit=1`
        : '');
    const dbPath = extractSqliteFilePath(databaseUrl);
    if (!dbPath || !this.prisma.isConfigured()) {
      throw new BadRequestException('Database is not configured for backup or restore');
    }
    return { dbPath: path.resolve(dbPath), databaseUrl };
  }

  async listBackups(): Promise<BackupFileEntry[]> {
    const backupsDir = this.resolveBackupsDir();
    await mkdir(backupsDir, { recursive: true });
    const entries = await readdir(backupsDir, { withFileTypes: true });
    const results: BackupFileEntry[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.db')) {
        continue;
      }
      const filePath = path.join(backupsDir, entry.name);
      const info = await stat(filePath);
      results.push({
        fileName: entry.name,
        filePath,
        sizeBytes: info.size,
        modifiedAt: info.mtime.toISOString(),
      });
    }

    return results.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  }

  async createBackup(targetDirectory: string | undefined, actorId: string): Promise<BackupResult> {
    const { dbPath } = this.resolveLiveDbPath();
    const targetDir = targetDirectory?.trim()
      ? path.resolve(targetDirectory.trim())
      : this.resolveBackupsDir();
    await mkdir(targetDir, { recursive: true });

    const createdAt = new Date().toISOString();
    const stamp = formatLocalDateTimeStamp(new Date());
    const fileName = `Rent-Backup_${stamp}.db`;
    const filePath = path.resolve(targetDir, fileName);
    if (filePath === dbPath) {
      throw new BadRequestException('Backup destination cannot overwrite the live database file');
    }

    const normalizedForSqlite = filePath.replaceAll('\\', '/');
    await this.prisma.$executeRawUnsafe(
      `VACUUM INTO '${escapeSqlStringLiteral(normalizedForSqlite)}';`,
    );

    const info = await stat(filePath);
    await this.auditService.record({
      action: 'BACKUP_CREATE',
      entityType: 'Backup',
      performedByUserId: actorId,
      metadata: { fileName, filePath, sizeBytes: info.size },
    });

    return {
      filePath,
      fileName,
      sizeBytes: info.size,
      createdAt,
    };
  }

  async restoreBackup(sourcePath: string, actorId: string): Promise<RestoreResult> {
    const resolvedSource = path.resolve(sourcePath);
    const { dbPath, databaseUrl } = this.resolveLiveDbPath();

    let headerBytes: Buffer;
    try {
      const full = await readFile(resolvedSource);
      headerBytes = full.subarray(0, 16);
    } catch {
      throw new BadRequestException(`Backup file not found at ${resolvedSource}`);
    }

    if (headerBytes.toString('utf8', 0, 15) !== 'SQLite format 3') {
      throw new BadRequestException('Selected file is not a valid SQLite database');
    }

    const probeUrl = `file:${resolvedSource.replaceAll('\\', '/')}?connection_limit=1`;
    const probeClient = new PrismaClient({
      datasources: { db: { url: probeUrl } },
    });
    let integrityCheck: string;
    try {
      await probeClient.$connect();
      const rows =
        await probeClient.$queryRawUnsafe<Array<{ integrity_check?: string }>>(
          'PRAGMA integrity_check;',
        );
      integrityCheck = String(rows[0]?.integrity_check ?? '').toLowerCase();
      if (integrityCheck !== 'ok') {
        throw new BadRequestException(`Backup failed SQLite integrity check: ${integrityCheck}`);
      }

      const tables = await probeClient.$queryRawUnsafe<Array<{ name?: string }>>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('User', 'SystemSetting');",
      );
      if (tables.length === 0) {
        throw new BadRequestException(
          'Selected SQLite file does not contain Rent Management System tables',
        );
      }
    } finally {
      await probeClient.$disconnect();
    }

    const backupsDir = this.resolveBackupsDir();
    await mkdir(backupsDir, { recursive: true });
    const stamp = formatLocalDateTimeStamp(new Date());
    const safetySnapshotPath = path.join(backupsDir, `Rent-Pre-Restore-Backup_${stamp}.db`);
    await this.prisma.$executeRawUnsafe(
      `VACUUM INTO '${escapeSqlStringLiteral(safetySnapshotPath.replaceAll('\\', '/'))}';`,
    );

    await this.prisma.$disconnect();
    try {
      await copyFile(resolvedSource, dbPath);
      await rm(`${dbPath}-wal`, { force: true });
      await rm(`${dbPath}-shm`, { force: true });

      await runPrismaMigrateDeploy({
        databaseUrl,
        prismaSchemaPath: process.env.PRISMA_SCHEMA_PATH,
      });
    } finally {
      await this.prisma.$connect();
      await applySqlitePragmas(this.prisma);
    }

    const restoredAt = new Date().toISOString();
    const actorExists = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true },
    });
    await this.auditService.record({
      action: 'BACKUP_RESTORE',
      entityType: 'Backup',
      performedByUserId: actorExists ? actorId : null,
      metadata: {
        restoredFromPath: resolvedSource,
        safetySnapshotPath,
        integrityCheck,
      },
    });

    return {
      restoredFromPath: resolvedSource,
      safetySnapshotPath,
      integrityCheck,
      restoredAt,
    };
  }
}
