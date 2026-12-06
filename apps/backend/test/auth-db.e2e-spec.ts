import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { resetBackendConfigForTests } from '../src/config/env.js';
import { runPrismaMigrateDeploy } from '../src/database/prisma/migration-runner.js';
import { PrismaService } from '../src/database/prisma/prisma.service.js';
import { applySqlitePragmas } from '../src/database/sqlite/sqlite-pragmas.js';

describe('SQLite + Prisma + Local Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tempRoot: string;
  let databaseUrl: string;
  const originalEnv = { ...process.env };
  const testToken = 'auth-db-e2e-token';

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-auth-db-'));
    const dbDir = path.join(tempRoot, 'database');
    const backupsDir = path.join(tempRoot, 'backups');
    fs.mkdirSync(dbDir, { recursive: true });
    fs.mkdirSync(backupsDir, { recursive: true });

    const dbFile = path.join(dbDir, 'app.db').replace(/\\/g, '/');
    databaseUrl = `file:${dbFile}?connection_limit=1`;

    resetBackendConfigForTests();
    process.env.NODE_ENV = 'test';
    process.env.API_TOKEN = testToken;
    process.env.USER_DATA_PATH = tempRoot;
    process.env.DATABASE_URL = databaseUrl;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
    resetBackendConfigForTests();
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('initializes SQLite in WAL mode with foreign_keys and busy_timeout and reports connected health', async () => {
    const journalRows =
      await prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>('PRAGMA journal_mode;');
    const fkRows =
      await prisma.$queryRawUnsafe<Array<{ foreign_keys: number | bigint }>>(
        'PRAGMA foreign_keys;',
      );
    const timeoutRows =
      await prisma.$queryRawUnsafe<Array<{ timeout: number | bigint }>>('PRAGMA busy_timeout;');

    expect(journalRows[0]?.journal_mode?.toLowerCase()).toBe('wal');
    expect(Number(fkRows[0]?.foreign_keys)).toBe(1);
    expect(Number(timeoutRows[0]?.timeout)).toBe(5000);

    await expect(
      prisma.session.create({
        data: {
          tokenHash: 'orphan-hash',
          userId: 'non-existent-user-id',
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    ).rejects.toThrow();

    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const healthRes = await request(server)
      .get('/health')
      .set(API_HEADERS.appToken, testToken)
      .expect(200);
    expect(healthRes.body).toMatchObject({
      status: 'ok',
      database: 'connected',
    });
  });

  it('handles first-run admin setup, login, /auth/me, logout, and audit logging', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const beforeSetup = await request(server)
      .get('/auth/setup-status')
      .set(API_HEADERS.appToken, testToken)
      .expect(200);
    expect(beforeSetup.body).toEqual({ needsSetup: true });

    const setupRes = await request(server)
      .post('/auth/setup-admin')
      .set(API_HEADERS.appToken, testToken)
      .send({
        fullName: 'Office Admin',
        username: 'admin',
        password: 'StrongPassword123',
      })
      .expect(201);

    expect(setupRes.body.user).toMatchObject({
      username: 'admin',
      fullName: 'Office Admin',
      role: 'ADMIN',
      isActive: true,
    });
    expect(typeof setupRes.body.token).toBe('string');

    await request(server)
      .post('/auth/setup-admin')
      .set(API_HEADERS.appToken, testToken)
      .send({
        fullName: 'Duplicate Admin',
        username: 'admin2',
        password: 'StrongPassword123',
      })
      .expect(409);

    const afterSetup = await request(server)
      .get('/auth/setup-status')
      .set(API_HEADERS.appToken, testToken)
      .expect(200);
    expect(afterSetup.body).toEqual({ needsSetup: false });

    await request(server)
      .post('/auth/login')
      .set(API_HEADERS.appToken, testToken)
      .send({ username: 'admin', password: 'wrong-password' })
      .expect(401);

    const loginRes = await request(server)
      .post('/auth/login')
      .set(API_HEADERS.appToken, testToken)
      .send({ username: 'admin', password: 'StrongPassword123' })
      .expect(200);

    const sessionToken = loginRes.body.token as string;
    const meRes = await request(server)
      .get('/auth/me')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    expect(meRes.body.user.username).toBe('admin');

    await request(server)
      .post('/auth/logout')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(204);

    await request(server)
      .get('/auth/me')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(401);

    const auditActions = (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map(
      (entry) => entry.action,
    );
    expect(auditActions).toEqual([
      'AUTH_SETUP_ADMIN',
      'AUTH_LOGIN_FAILED',
      'AUTH_LOGIN',
      'AUTH_LOGOUT',
    ]);
  });

  it('creates a pre-migration backup when running deploy on an existing database', async () => {
    const backupsDir = path.join(tempRoot, 'backups');
    await prisma.$disconnect();
    let result: Awaited<ReturnType<typeof runPrismaMigrateDeploy>>;
    try {
      result = await runPrismaMigrateDeploy({
        databaseUrl,
        backupsDir,
      });
    } finally {
      await prisma.$connect();
      await applySqlitePragmas(prisma);
    }

    expect(result.backupPath).not.toBeNull();
    expect(fs.existsSync(result.backupPath!)).toBe(true);
  }, 20_000);

  it('persists users and active sessions across backend restarts', async () => {
    const server1 = app.getHttpServer() as Parameters<typeof request>[0];
    const loginRes = await request(server1)
      .post('/auth/login')
      .set(API_HEADERS.appToken, testToken)
      .send({ username: 'admin', password: 'StrongPassword123' })
      .expect(200);
    const persistedToken = loginRes.body.token as string;

    await app.close();

    const restartedModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = restartedModule.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    const server2 = app.getHttpServer() as Parameters<typeof request>[0];
    const statusRes = await request(server2)
      .get('/auth/setup-status')
      .set(API_HEADERS.appToken, testToken)
      .expect(200);
    expect(statusRes.body).toEqual({ needsSetup: false });

    const meRes = await request(server2)
      .get('/auth/me')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${persistedToken}`)
      .expect(200);
    expect(meRes.body.user.username).toBe('admin');
  }, 30_000);
});
