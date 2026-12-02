import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import type {
  AuthSessionResponse,
  BuildingDashboardOverview,
  BuildingRecord,
  OverdueChargePromptRecord,
  PaginatedResult,
  PdfTemplatePayload,
  RentChargeRecord,
  RoomRecord,
} from '@rent/shared-types';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { resetBackendConfigForTests } from '../src/config/env.js';
import { seedDemoDatabase } from '../src/database/seed-demo.js';

describe('Demo Database Seeder (e2e)', () => {
  let app: INestApplication;
  let tempRoot: string;
  let dbUrl: string;
  const originalEnv = { ...process.env };
  const appToken = 'seed-demo-e2e-token';

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-seed-e2e-'));
    const dbDir = path.join(tempRoot, 'database');
    fs.mkdirSync(dbDir, { recursive: true });
    const dbFile = path.join(dbDir, 'app.db').replace(/\\/g, '/');
    dbUrl = `file:${dbFile}?connection_limit=1`;

    const summary = await seedDemoDatabase({ databaseUrl: dbUrl, reset: true });
    expect(summary.skipped).toBe(false);
    expect(summary.buildingsCreated).toBe(4);
    expect(summary.roomsCreated).toBeGreaterThanOrEqual(38);
    expect(summary.leasesCreated).toBeGreaterThanOrEqual(30);
    expect(summary.chargesCreated).toBeGreaterThan(200);

    // Repeating without --reset must be idempotent and skip safely
    const secondRun = await seedDemoDatabase({ databaseUrl: dbUrl });
    expect(secondRun.skipped).toBe(true);

    resetBackendConfigForTests();
    process.env.NODE_ENV = 'test';
    process.env.API_TOKEN = appToken;
    process.env.USER_DATA_PATH = tempRoot;
    process.env.DATABASE_URL = dbUrl;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    resetBackendConfigForTests();
    process.env = originalEnv;
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('allows admin / adminadmin login and exposes populated 24-month buildings, dashboards, invoices, and late-fee prompts', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const loginRes = await request(server)
      .post('/auth/login')
      .set(API_HEADERS.appToken, appToken)
      .send({ username: 'admin', password: 'adminadmin' })
      .expect(200);
    const session = loginRes.body as AuthSessionResponse;
    expect(session.user.username).toBe('admin');
    expect(session.user.role).toBe('ADMIN');

    const buildingsRes = await request(server)
      .get('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const buildings = buildingsRes.body as BuildingRecord[];
    expect(buildings).toHaveLength(4);
    expect(buildings.map((b) => b.code)).toContain('BLD-BOLE');

    const boleBuilding = buildings.find((b) => b.code === 'BLD-BOLE')!;
    const dashRes = await request(server)
      .get(`/buildings/${boleBuilding.id}/dashboard`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const dashboard = dashRes.body as BuildingDashboardOverview;
    expect(dashboard.monthlyTrend).toHaveLength(6);
    expect(dashboard.monthlyTrend.every((m) => m.billedCents > 0 && m.collectedCents > 0)).toBe(
      true,
    );
    expect(dashboard.sparklineDates).toHaveLength(14);
    expect(dashboard.dailyOccupancySparkline).toHaveLength(14);
    expect(dashboard.dailyOccupancySparkline[13]).toBeGreaterThan(0);
    expect(dashboard.recentPayments.length).toBeGreaterThan(0);
    expect(dashboard.recentExpenses.length).toBeGreaterThan(0);
    expect(dashboard.pendingLateFeePrompts.length).toBeGreaterThan(0);

    const chargesRes = await request(server)
      .get(`/finance/charges?buildingId=${boleBuilding.id}&page=1&pageSize=20`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const firstCharge = (chargesRes.body as PaginatedResult<RentChargeRecord>).items[0]!;
    expect(firstCharge.lineItems.length).toBeGreaterThanOrEqual(4);
    expect(firstCharge.vatCents).toBe(Math.round((firstCharge.baseRentCents * 1500) / 10000));

    const invoiceRes = await request(server)
      .get(`/finance/charges/${firstCharge.id}/invoice-html`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    expect((invoiceRes.body as PdfTemplatePayload).html).toContain(firstCharge.leaseNumber);

    const promptsRes = await request(server)
      .get('/finance/overdue-prompts')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    expect((promptsRes.body as OverdueChargePromptRecord[]).length).toBeGreaterThan(0);

    const roomsRes = await request(server)
      .get(`/rooms?buildingId=${boleBuilding.id}&page=1&pageSize=20`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const rooms = (roomsRes.body as PaginatedResult<RoomRecord>).items;
    expect(rooms.length).toBe(12);
    expect(
      rooms.every((r) => typeof r.sizeSqm === 'number' && r.sizeSqm > 0 && Boolean(r.notes)),
    ).toBe(true);
  });
});
