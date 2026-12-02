import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import type {
  BackupResult,
  BuildingDashboardOverview,
  BuildingRecord,
  ExpenseRecord,
  FinanceOverview,
  GeneratedDocumentResult,
  LeaseRecord,
  NotificationLogRecord,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
  ReportsOverview,
  RestoreResult,
  RoomRecord,
  TenantDocumentRecord,
  TenantRecord,
} from '@rent/shared-types';
import { fileTypeFromBuffer } from 'file-type';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { resetBackendConfigForTests } from '../src/config/env.js';

describe('Phase 8 Full Domain Modules (e2e)', () => {
  let app: INestApplication;
  let tempRoot: string;
  let adminToken: string;
  let accountantToken: string;
  let staffToken: string;
  const originalEnv = { ...process.env };
  const appToken = 'phase8-domain-e2e-token';

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-domain-e2e-'));
    const dbDir = path.join(tempRoot, 'database');
    fs.mkdirSync(dbDir, { recursive: true });
    const dbFile = path.join(dbDir, 'app.db').replace(/\\/g, '/');

    resetBackendConfigForTests();
    process.env.NODE_ENV = 'test';
    process.env.API_TOKEN = appToken;
    process.env.USER_DATA_PATH = tempRoot;
    process.env.DATABASE_URL = `file:${dbFile}?connection_limit=1`;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const setupRes = await request(server)
      .post('/auth/setup-admin')
      .set(API_HEADERS.appToken, appToken)
      .send({
        fullName: 'Main Admin',
        username: 'admin',
        password: 'AdminPassword123',
      })
      .expect(201);
    adminToken = setupRes.body.token as string;
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
    resetBackendConfigForTests();
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('enforces RBAC roles, creates staff users, and logs audit trail', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    await request(server)
      .post('/users')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Senior Accountant',
        username: 'acct1',
        role: 'ACCOUNTANT',
        password: 'Password123!',
      })
      .expect(201);

    await request(server)
      .post('/users')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Front Desk Staff',
        username: 'staff1',
        role: 'STAFF',
        password: 'Password123!',
      })
      .expect(201);

    const acctLogin = await request(server)
      .post('/auth/login')
      .set(API_HEADERS.appToken, appToken)
      .send({ username: 'acct1', password: 'Password123!' })
      .expect(200);
    accountantToken = acctLogin.body.token as string;

    const staffLogin = await request(server)
      .post('/auth/login')
      .set(API_HEADERS.appToken, appToken)
      .send({ username: 'staff1', password: 'Password123!' })
      .expect(200);
    staffToken = staffLogin.body.token as string;

    await request(server)
      .get('/users')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Unauthorized', code: 'NOPE', address: 'X', totalFloors: 1 })
      .expect(403);

    const auditRes = await request(server)
      .get('/audit-logs')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(3);
  });

  it('runs end-to-end property, lease, append-only ledger, reports, notifications, and hot backup/restore flows', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    // 1. Buildings & Rooms
    const buildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bole Tower A',
        code: 'BLD-A',
        address: 'Bole Road, Addis Ababa',
        totalFloors: 5,
      })
      .expect(201);
    const building = buildingRes.body as BuildingRecord;

    const roomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: building.id,
        roomNumber: '201',
        floor: 2,
        roomType: '2BR Suite',
        monthlyRate: 25000,
        status: 'VACANT',
      })
      .expect(201);
    const room = roomRes.body as RoomRecord;
    expect(room.monthlyRateCents).toBe(2_500_000);

    // 2. Tenant & Document Upload
    const tenantRes = await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        buildingId: building.id,
        fullName: 'Abebe Kebede',
        phone: '+251911223344',
        email: 'abebe@example.com',
        idNumber: 'ETH-8899',
      })
      .expect(201);
    const tenant = tenantRes.body as TenantRecord;
    expect(tenant.buildingId).toBe(building.id);

    const docRes = await request(server)
      .post(`/tenants/${tenant.id}/documents`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        fileName: 'national-id.txt',
        base64Data: Buffer.from('Sample ID copy').toString('base64'),
      })
      .expect(201);
    const doc = docRes.body as TenantDocumentRecord;
    expect(fs.existsSync(doc.storedPath)).toBe(true);

    // 3. Lease Creation -> Room becomes OCCUPIED -> Double lease blocked -> Renewal works
    const leaseRes = await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        roomId: room.id,
        tenantId: tenant.id,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        monthlyRent: 25000,
        deposit: 25000,
        billingDay: 1,
      })
      .expect(201);
    const lease = leaseRes.body as LeaseRecord;
    expect(lease.status).toBe('ACTIVE');

    const roomListAfterLease = await request(server)
      .get(`/rooms?buildingId=${building.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect((roomListAfterLease.body as PaginatedResult<RoomRecord>).items[0]?.status).toBe(
      'OCCUPIED',
    );

    await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        roomId: room.id,
        tenantId: tenant.id,
        startDate: '2026-02-01',
        endDate: '2026-12-31',
        monthlyRent: 25000,
      })
      .expect(409);

    await request(server)
      .post(`/leases/${lease.id}/renew`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ newEndDate: '2027-06-30', newMonthlyRent: 27000 })
      .expect(200);

    // Revert rent rate back via renewal or keep 27,000 for charges generation
    // 4. Finance: Charges, Payments, Staff forbidden from reversal, Accountant reverses, Expenses & Void
    const genRes = await request(server)
      .post('/finance/charges/generate')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ periodMonth: '2026-10' })
      .expect(200);
    expect(genRes.body).toEqual({ createdCount: 1, skippedCount: 0 });

    const chargesRes = await request(server)
      .get(`/finance/charges?leaseId=${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const charge = (chargesRes.body as PaginatedResult<RentChargeRecord>).items[0]!;
    expect(charge.amountCents).toBe(2_700_000);
    expect(charge.status).toBe('OPEN');

    const payRes = await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 27000,
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'CBE-9921',
      })
      .expect(201);
    const payment = payRes.body as PaymentEntryRecord;
    expect(payment.amountCents).toBe(2_700_000);

    const chargesPaid = await request(server)
      .get(`/finance/charges?leaseId=${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect((chargesPaid.body as PaginatedResult<RentChargeRecord>).items[0]?.status).toBe('PAID');

    // Receipt HTML
    const receiptRes = await request(server)
      .get(`/finance/payments/${payment.id}/receipt-html`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect((receiptRes.body as PdfTemplatePayload).html).toContain(payment.entryNumber);

    // Staff forbidden from reversing posted payment
    await request(server)
      .post(`/finance/payments/${payment.id}/reverse`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ reason: 'Wrong amount entered' })
      .expect(403);

    // Accountant appends REVERSAL -> charge returns to OPEN -> double reversal rejected
    const revRes = await request(server)
      .post(`/finance/payments/${payment.id}/reverse`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ reason: 'Duplicate bank slip entry' })
      .expect(200);
    const reversal = revRes.body as PaymentEntryRecord;
    expect(reversal.entryType).toBe('REVERSAL');
    expect(reversal.amountCents).toBe(-2_700_000);

    await request(server)
      .post(`/finance/payments/${payment.id}/reverse`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ reason: 'Try twice' })
      .expect(409);

    const chargesAfterReversal = await request(server)
      .get(`/finance/charges?leaseId=${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    expect((chargesAfterReversal.body as PaginatedResult<RentChargeRecord>).items[0]?.status).toBe(
      'OPEN',
    );

    // Expense create + void
    const expRes = await request(server)
      .post('/finance/expenses')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({
        buildingId: building.id,
        title: 'Elevator Servicing',
        category: 'Maintenance',
        amount: 4500,
        expenseDate: '2026-10-15',
      })
      .expect(201);
    const expense = expRes.body as ExpenseRecord;

    const voidExpRes = await request(server)
      .post(`/finance/expenses/${expense.id}/void`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ reason: 'Cancelled invoice' })
      .expect(200);
    expect((voidExpRes.body as ExpenseRecord).isVoided).toBe(true);

    // 5. Domain Reports (JSON, ExcelJS, PDF HTML, Word Agreement & Overdue Notice)
    const overviewRes = await request(server)
      .get('/reports/overview?month=2026-10')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    const overview = overviewRes.body as ReportsOverview;
    expect(overview.occupancy[0]?.occupiedRooms).toBe(1);
    expect(overview.overdueBalances[0]?.leaseId).toBe(lease.id);

    const domainExcel = await request(server)
      .post('/reports/export-excel')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ kind: 'overdue-balances', month: '2026-10' })
      .expect(200);
    const excelDoc = domainExcel.body as GeneratedDocumentResult;
    const excelMime = await fileTypeFromBuffer(new Uint8Array(fs.readFileSync(excelDoc.filePath)));
    expect(excelMime?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    const agreementRes = await request(server)
      .post('/reports/lease-agreement-word')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ leaseId: lease.id })
      .expect(200);
    const wordDoc = agreementRes.body as GeneratedDocumentResult;
    const docxMime = await fileTypeFromBuffer(new Uint8Array(fs.readFileSync(wordDoc.filePath)));
    expect(docxMime?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );

    const noticeRes = await request(server)
      .post('/reports/overdue-notice-word')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ leaseId: lease.id })
      .expect(200);
    expect(fs.existsSync((noticeRes.body as GeneratedDocumentResult).filePath)).toBe(true);

    const domainPdfHtml = await request(server)
      .post('/reports/export-pdf-html')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ kind: 'collection-summary', month: '2026-10' })
      .expect(200);
    expect((domainPdfHtml.body as PdfTemplatePayload).html).toContain('Bole Tower A');

    // 5b. Building Dashboard & Strict Building Isolation checks
    const secondBuildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kazanchis Annex',
        code: 'BLD-B',
        address: 'Kazanchis, Addis Ababa',
        totalFloors: 3,
      })
      .expect(201);
    const buildingB = secondBuildingRes.body as BuildingRecord;

    const roomBRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: buildingB.id,
        roomNumber: '101',
        floor: 1,
        roomType: 'Studio',
        monthlyRate: 15000,
        status: 'VACANT',
      })
      .expect(201);
    const roomB = roomBRes.body as RoomRecord;

    await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        roomId: roomB.id,
        tenantId: tenant.id,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        monthlyRent: 15000,
        deposit: 0,
        billingDay: 1,
      })
      .expect(400);

    const dashRes = await request(server)
      .get(`/buildings/${building.id}/dashboard`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const dashboard = dashRes.body as BuildingDashboardOverview;
    expect(dashboard.building.id).toBe(building.id);
    expect(dashboard.occupancyRatePercent).toBe(100);
    expect(dashboard.monthlyTrend).toHaveLength(6);
    expect(dashboard.dailyCollectedSparkline).toHaveLength(14);
    expect(dashboard.finance.totalBilledCents).toBe(2_700_000);
    expect(dashboard.finance.totalCollectedCents).toBe(0);

    const financeOverviewB = await request(server)
      .get(`/finance/overview?buildingId=${buildingB.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((financeOverviewB.body as FinanceOverview).totalBilledCents).toBe(0);

    const tenantsB = await request(server)
      .get(`/tenants?buildingId=${buildingB.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((tenantsB.body as PaginatedResult<TenantRecord>).items).toHaveLength(0);

    // 6. Offline Notifications Boundary
    const notifRes = await request(server)
      .post('/notifications/preview')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        channel: 'SMS',
        recipient: '+251911223344',
        subject: 'Rent Reminder',
        message: 'Rent is due soon',
      })
      .expect(200);
    expect((notifRes.body as NotificationLogRecord).status).toBe('SKIPPED_OFFLINE');

    // 7. Hot Backup via VACUUM INTO + Safe Restore verification
    const backupRes = await request(server)
      .post('/backups')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(200);
    const backup = backupRes.body as BackupResult;
    expect(fs.existsSync(backup.filePath)).toBe(true);
    expect(backup.sizeBytes).toBeGreaterThan(0);

    // Mutate DB AFTER backup snapshot
    await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: building.id,
        fullName: 'Temporary Post-Backup Tenant',
        phone: '+251999999999',
      })
      .expect(201);

    const restoreRes = await request(server)
      .post('/backups/restore')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sourcePath: backup.filePath })
      .expect(200);
    const restore = restoreRes.body as RestoreResult;
    expect(restore.integrityCheck).toBe('ok');
    expect(fs.existsSync(restore.safetySnapshotPath)).toBe(true);

    // Confirm post-backup tenant is gone and pre-backup tenant remains intact
    const tenantsAfterRestore = await request(server)
      .get('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const tenantNames = (tenantsAfterRestore.body as PaginatedResult<TenantRecord>).items.map(
      (t) => t.fullName,
    );
    expect(tenantNames).toContain('Abebe Kebede');
    expect(tenantNames).not.toContain('Temporary Post-Backup Tenant');
  }, 30_000);
});
