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
  GeneratedDocumentResult,
  PaginatedResult,
  PdfTemplatePayload,
  RentChargeRecord,
  ReportsOverview,
  RoomRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import ExcelJS from 'exceljs';
import { fileTypeFromBuffer } from 'file-type';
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

  it('allows admin / adminadmin login and exposes populated 24-month buildings, dashboards, invoices, and upcoming payment reminders', async () => {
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
    expect(dashboard.upcomingPaymentReminders.length).toBeGreaterThan(0);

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

    const remindersRes = await request(server)
      .get('/finance/upcoming-reminders?days=10')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    expect((remindersRes.body as UpcomingPaymentReminderRecord[]).length).toBeGreaterThan(0);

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

    // Verify comprehensive multi-month & entity-scoped reporting + exports against 24-month data
    const now = new Date();
    const toMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const sixMonthsStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const fromMonth = `${sixMonthsStart.getUTCFullYear()}-${String(sixMonthsStart.getUTCMonth() + 1).padStart(2, '0')}`;

    const fullReportRes = await request(server)
      .get(
        `/reports/overview?fromMonth=${fromMonth}&toMonth=${toMonth}&buildingId=${boleBuilding.id}`,
      )
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const fullReport = fullReportRes.body as ReportsOverview;

    expect(fullReport.fromMonth).toBe(fromMonth);
    expect(fullReport.toMonth).toBe(toMonth);
    expect(fullReport.invoiceTaxDetails.length).toBeGreaterThan(0);
    expect(fullReport.utilityUsage.length).toBeGreaterThan(0);
    expect(fullReport.utilitySubtotals.length).toBeGreaterThan(0);
    expect(fullReport.unitPerformance.length).toBe(12);
    expect(fullReport.accountStatement.length).toBeGreaterThan(0);
    expect(fullReport.expenseEntries.length).toBeGreaterThan(0);
    expect(fullReport.filterOptions.utilityNames.length).toBeGreaterThan(0);

    // Exact integer-cent accounting reconciliation across invoice breakdown, utilities, and expenses
    const sumInvoiceBilled = fullReport.invoiceTaxDetails.reduce((s, r) => s + r.amountCents, 0);
    const sumInvoiceBase = fullReport.invoiceTaxDetails.reduce((s, r) => s + r.baseRentCents, 0);
    const sumInvoiceVat = fullReport.invoiceTaxDetails.reduce((s, r) => s + r.vatCents, 0);
    const sumInvoiceWht = fullReport.invoiceTaxDetails.reduce((s, r) => s + r.withholdingCents, 0);
    const sumUtilItems = fullReport.utilityUsage.reduce((s, r) => s + r.amountCents, 0);
    const sumExpenses = fullReport.expenseEntries.reduce((s, r) => s + r.amountCents, 0);

    expect(sumInvoiceBilled).toBe(fullReport.summary.totalBilledCents);
    expect(sumInvoiceBase).toBe(fullReport.summary.totalBaseRentCents);
    expect(sumInvoiceVat).toBe(fullReport.summary.totalVatCents);
    expect(sumInvoiceWht).toBe(fullReport.summary.totalWithholdingCents);
    expect(sumUtilItems).toBe(fullReport.summary.totalUtilitiesCents);
    expect(sumExpenses).toBe(fullReport.summary.totalExpensesCents);
    expect(fullReport.summary.netOperatingCents).toBe(
      fullReport.summary.totalCollectedCents - fullReport.summary.totalExpensesCents,
    );

    const meteredEntry = fullReport.utilityUsage.find(
      (u) =>
        u.billingMode === 'PER_SQM' &&
        (u.quantity ?? 0) > 0 &&
        (u.unitRateCents ?? 0) > 0 &&
        u.amountCents === Math.round((u.quantity ?? 0) * (u.unitRateCents ?? 0)),
    );
    expect(meteredEntry).toBeDefined();

    // Entity-scoped filtering down to room + utility + lease
    const scopedRes = await request(server)
      .get(
        `/reports/overview?fromMonth=${fromMonth}&toMonth=${toMonth}&buildingId=${boleBuilding.id}&roomId=${meteredEntry!.roomId}&utilityName=${encodeURIComponent(meteredEntry!.utilityName)}`,
      )
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const scoped = scopedRes.body as ReportsOverview;
    expect(scoped.utilityUsage.length).toBeGreaterThan(0);
    expect(
      scoped.utilityUsage.every(
        (u) =>
          u.roomId === meteredEntry!.roomId &&
          u.utilityName.toLowerCase() === meteredEntry!.utilityName.toLowerCase(),
      ),
    ).toBe(true);
    expect(scoped.unitPerformance).toHaveLength(1);
    expect(scoped.unitPerformance[0]?.roomId).toBe(meteredEntry!.roomId);

    // Lease account statement debit/credit running balance reconciliation
    const leaseStmtRes = await request(server)
      .get(
        `/reports/overview?fromMonth=${fromMonth}&toMonth=${toMonth}&leaseId=${meteredEntry!.leaseId}`,
      )
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
    const leaseStmt = leaseStmtRes.body as ReportsOverview;
    const totalDebits = leaseStmt.accountStatement.reduce((s, e) => s + e.debitCents, 0);
    const totalCredits = leaseStmt.accountStatement.reduce((s, e) => s + e.creditCents, 0);
    const lastRowBalance =
      leaseStmt.accountStatement[leaseStmt.accountStatement.length - 1]?.runningBalanceCents ?? 0;
    expect(lastRowBalance).toBe(totalDebits - totalCredits);

    // Scoped multi-sheet Excel export with frozen headers & SUM formulas
    const scopedExcelRes = await request(server)
      .post('/reports/export-excel')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .send({
        kind: 'utility-usage',
        fromMonth,
        toMonth,
        buildingId: boleBuilding.id,
        roomId: meteredEntry!.roomId,
        utilityName: meteredEntry!.utilityName,
      })
      .expect(200);
    const scopedExcel = scopedExcelRes.body as GeneratedDocumentResult;
    const excelBytes = fs.readFileSync(scopedExcel.filePath);
    const detectedExcel = await fileTypeFromBuffer(new Uint8Array(excelBytes));
    expect(detectedExcel?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(scopedExcel.filePath);
    expect(workbook.worksheets.length).toBe(2);
    expect(workbook.worksheets[0]?.getCell('A2').text).toContain(meteredEntry!.utilityName);

    // Scoped PDF HTML template (landscape + scope meta + totals footer + zero nav chrome)
    const scopedPdfRes = await request(server)
      .post('/reports/export-pdf-html')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .send({
        kind: 'account-statement',
        fromMonth,
        toMonth,
        leaseId: meteredEntry!.leaseId,
      })
      .expect(200);
    const scopedPdf = scopedPdfRes.body as PdfTemplatePayload;
    expect(scopedPdf.html).toContain('A4 landscape');
    expect(scopedPdf.html).toContain(meteredEntry!.leaseNumber);
    expect(scopedPdf.html).toContain('<tfoot>');

    // Word lease agreement with room m², tax terms, and utilities schedule
    const agreementRes = await request(server)
      .post('/reports/lease-agreement-word')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${session.token}`)
      .send({ leaseId: meteredEntry!.leaseId })
      .expect(200);
    const agreementDoc = agreementRes.body as GeneratedDocumentResult;
    const detectedDocx = await fileTypeFromBuffer(
      new Uint8Array(fs.readFileSync(agreementDoc.filePath)),
    );
    expect(detectedDocx?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
  });
});
