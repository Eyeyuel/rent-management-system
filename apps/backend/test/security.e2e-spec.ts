import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { API_HEADERS } from '@rent/shared-config';
import type { AuthSessionResponse, TenantRecord } from '@rent/shared-types';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { resetBackendConfigForTests } from '../src/config/env.js';
import { configureBackendSecurity } from '../src/config/security-middleware.js';

describe('Security Hardening (e2e)', () => {
  let app: NestExpressApplication;
  let tempRoot: string;
  const originalEnv = { ...process.env };
  const testToken = 'security-e2e-app-token-0123456789';

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-security-e2e-'));
    const dbDir = path.join(tempRoot, 'database');
    const backupsDir = path.join(tempRoot, 'backups');
    fs.mkdirSync(dbDir, { recursive: true });
    fs.mkdirSync(backupsDir, { recursive: true });

    const dbFile = path.join(dbDir, 'app.db').replace(/\\/g, '/');

    resetBackendConfigForTests();
    process.env.NODE_ENV = 'test';
    process.env.API_TOKEN = testToken;
    process.env.USER_DATA_PATH = tempRoot;
    process.env.DATABASE_URL = `file:${dbFile}?connection_limit=1`;
    process.env.AUTH_MAX_FAILED_ATTEMPTS = '3';
    process.env.AUTH_LOCKOUT_WINDOW_MS = '60000';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureBackendSecurity(app);
    await app.init();
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
    resetBackendConfigForTests();
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('sets defensive HTTP headers, enforces login lockout, validates uploads, and rejects foreign SQLite restores', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const setupStatusRes = await request(server)
      .get('/auth/setup-status')
      .set(API_HEADERS.appToken, testToken)
      .expect(200);

    expect(setupStatusRes.headers['x-content-type-options']).toBe('nosniff');
    expect(setupStatusRes.headers['x-frame-options']).toBe('DENY');
    expect(setupStatusRes.headers['referrer-policy']).toBe('no-referrer');
    expect(setupStatusRes.headers['cache-control']).toBe('no-store');
    expect(setupStatusRes.headers['x-powered-by']).toBeUndefined();

    const adminRes = await request(server)
      .post('/auth/setup-admin')
      .set(API_HEADERS.appToken, testToken)
      .send({
        username: 'secadmin',
        fullName: 'Security Admin',
        password: 'StrongPassword#2026',
      })
      .expect(201);
    const adminToken = (adminRes.body as AuthSessionResponse).token;

    // 3 consecutive failures trigger 429 lockout
    for (let i = 0; i < 3; i += 1) {
      await request(server)
        .post('/auth/login')
        .set(API_HEADERS.appToken, testToken)
        .send({ username: 'secadmin', password: 'WrongPassword123' })
        .expect(401);
    }

    await request(server)
      .post('/auth/login')
      .set(API_HEADERS.appToken, testToken)
      .send({ username: 'secadmin', password: 'StrongPassword#2026' })
      .expect(429);

    // Tenant creation & unsafe upload blocking (requires building with at least one room)
    const secBuildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Security Test Building',
        code: 'SEC-B1',
        address: 'Security Ave',
        totalFloors: 2,
      })
      .expect(201);
    const secBuildingId = (secBuildingRes.body as { id: string }).id;

    await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: secBuildingId,
        fullName: 'Blocked Without Room',
        tinNumber: 'TIN-SEC-01',
        phone: '+251900112200',
      })
      .expect(400);

    await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: secBuildingId,
        roomNumber: '101',
        floor: 1,
        roomType: 'Office',
        monthlyRate: 12000,
        status: 'VACANT',
      })
      .expect(201);

    const tenantRes = await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: secBuildingId,
        fullName: 'Upload Guard Tenant',
        tinNumber: 'TIN-SEC-02',
        phone: '+251900112233',
      })
      .expect(201);
    const tenant = tenantRes.body as TenantRecord;

    await request(server)
      .post(`/tenants/${tenant.id}/documents`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'payload.exe',
        base64Data: Buffer.from('MZfakeexecutable').toString('base64'),
      })
      .expect(400);

    await request(server)
      .post(`/tenants/${tenant.id}/documents`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'evil.txt',
        base64Data: Buffer.from('<script>alert(1)</script>').toString('base64'),
      })
      .expect(400);

    await request(server)
      .post(`/tenants/${tenant.id}/documents`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'lease-notes.txt',
        base64Data: Buffer.from('Clean lease addendum text').toString('base64'),
      })
      .expect(201);

    // Foreign non-Rent SQLite DB restore rejected
    const foreignDbPath = path.join(tempRoot, 'foreign.db');
    const foreignClient = new PrismaClient({
      datasources: { db: { url: `file:${foreignDbPath.replace(/\\/g, '/')}` } },
    });
    await foreignClient.$connect();
    await foreignClient.$executeRawUnsafe('CREATE TABLE Dummy (id INTEGER PRIMARY KEY);');
    await foreignClient.$disconnect();

    await request(server)
      .post('/backups/restore')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sourcePath: foreignDbPath })
      .expect(400);
  }, 30_000);
});
