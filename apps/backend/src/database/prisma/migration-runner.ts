import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);

export function extractSqliteFilePath(databaseUrl: string): string | null {
  if (!databaseUrl.startsWith('file:')) {
    return null;
  }
  const withoutScheme = databaseUrl.slice('file:'.length);
  const withoutQuery = withoutScheme.split('?')[0] ?? '';
  if (!withoutQuery || withoutQuery === ':memory:') {
    return null;
  }
  return decodeURIComponent(withoutQuery);
}

export function backupDatabaseBeforeMigration(
  databaseUrl: string,
  backupsDir: string,
): string | null {
  const dbFilePath = extractSqliteFilePath(databaseUrl);
  if (!dbFilePath || !fs.existsSync(dbFilePath) || !backupsDir) {
    return null;
  }

  fs.mkdirSync(backupsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupsDir, `app-pre-migrate-${stamp}.db`);
  fs.copyFileSync(dbFilePath, backupPath);

  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${dbFilePath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.copyFileSync(sidecar, `${backupPath}${suffix}`);
    }
  }

  return backupPath;
}

export function resolvePrismaSchemaPath(explicitPath?: string): string {
  if (explicitPath && fs.existsSync(explicitPath)) {
    return explicitPath;
  }

  const startDirs = [path.dirname(fileURLToPath(import.meta.url)), process.cwd()];
  for (const startDir of startDirs) {
    let dir = path.resolve(startDir);
    for (let depth = 0; depth < 8; depth += 1) {
      const candidate = path.join(dir, 'prisma', 'schema.prisma');
      if (fs.existsSync(candidate)) {
        return candidate;
      }
      const parent = path.dirname(dir);
      if (parent === dir) {
        break;
      }
      dir = parent;
    }
  }

  throw new Error('Could not locate prisma/schema.prisma');
}

function resolvePrismaCliEntrypoint(): string {
  const prismaPkgPath = require.resolve('prisma/package.json');
  const prismaDir = path.dirname(prismaPkgPath);
  const cliEntry = path.join(prismaDir, 'build', 'index.js');
  if (!fs.existsSync(cliEntry)) {
    throw new Error(`Prisma CLI entrypoint not found at ${cliEntry}`);
  }
  return cliEntry;
}

export async function runPrismaMigrateDeploy(options: {
  databaseUrl: string;
  backupsDir?: string;
  prismaSchemaPath?: string;
}): Promise<{ backupPath: string | null }> {
  const dbFilePath = extractSqliteFilePath(options.databaseUrl);
  if (dbFilePath) {
    fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  }

  const backupPath = options.backupsDir
    ? backupDatabaseBeforeMigration(options.databaseUrl, options.backupsDir)
    : null;

  const schemaPath = resolvePrismaSchemaPath(options.prismaSchemaPath);
  const cliEntry = resolvePrismaCliEntrypoint();

  await execFileAsync(process.execPath, [cliEntry, 'migrate', 'deploy', '--schema', schemaPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      DATABASE_URL: options.databaseUrl,
    },
  });

  return { backupPath };
}
