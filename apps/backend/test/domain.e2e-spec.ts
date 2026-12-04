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
  MonthlyBillingPreviewLeaseRow,
  NotificationLogRecord,
  OverdueChargePromptRecord,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
  ReportsOverview,
  RestoreResult,
  RoomRecord,
  TenantDocumentRecord,
  TenantRecord,
  UtilityTemplateRecord,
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
        roomType: 'Office',
        sizeSqm: 78.5,
        monthlyRate: 25000,
        status: 'VACANT',
        notes: 'Corner suite overlooking landscaped courtyard with split AC.',
      })
      .expect(201);
    const room = roomRes.body as RoomRecord;
    expect(room.monthlyRateCents).toBe(2_500_000);
    expect(room.sizeSqm).toBe(78.5);
    expect(room.notes).toBe('Corner suite overlooking landscaped courtyard with split AC.');

    const descSearchRes = await request(server)
      .get('/rooms?search=landscaped')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect((descSearchRes.body as { items: RoomRecord[] }).items.map((r) => r.id)).toContain(
      room.id,
    );

    const updatedRoomRes = await request(server)
      .patch(`/rooms/${room.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sizeSqm: '', notes: '' })
      .expect(200);
    expect((updatedRoomRes.body as RoomRecord).sizeSqm).toBeNull();
    expect((updatedRoomRes.body as RoomRecord).notes).toBeNull();

    const restoredRoomRes = await request(server)
      .patch(`/rooms/${room.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sizeSqm: 78.5,
        notes: 'Corner suite overlooking landscaped courtyard with split AC.',
      })
      .expect(200);
    expect((restoredRoomRes.body as RoomRecord).sizeSqm).toBe(78.5);

    // Strict floor-prefixed room numbering & totalFloors bounds verification
    const numBuildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Addis Plaza',
        code: 'BLD-NUM',
        address: 'Kazanchis, Addis Ababa',
        totalFloors: 12,
      })
      .expect(201);
    const numBuilding = numBuildingRes.body as BuildingRecord;

    const groundRoomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: '001',
        floor: 0,
        roomType: 'Shop',
        monthlyRate: 20000,
      })
      .expect(201);
    expect((groundRoomRes.body as RoomRecord).roomNumber).toBe('001');

    const basementRoomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: 'b101',
        floor: -1,
        roomType: 'Store',
        monthlyRate: 9000,
      })
      .expect(201);
    expect((basementRoomRes.body as RoomRecord).roomNumber).toBe('B101');

    const tenthFloorRoomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: '1001',
        floor: 10,
        roomType: 'Office',
        monthlyRate: 30000,
      })
      .expect(201);
    const tenthFloorRoom = tenthFloorRoomRes.body as RoomRecord;
    expect(tenthFloorRoom.roomNumber).toBe('1001');

    await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: 'G-01',
        floor: 0,
        monthlyRate: 12000,
      })
      .expect(400);

    await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: '201',
        floor: 1,
        monthlyRate: 12000,
      })
      .expect(400);

    await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: building.id,
        roomNumber: '601',
        floor: 6,
        monthlyRate: 12000,
      })
      .expect(400);

    await request(server)
      .patch(`/rooms/${tenthFloorRoom.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floor: 2 })
      .expect(400);

    const movedRoomRes = await request(server)
      .patch(`/rooms/${tenthFloorRoom.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floor: 11, roomNumber: '1102' })
      .expect(200);
    expect((movedRoomRes.body as RoomRecord).roomNumber).toBe('1102');

    await request(server)
      .patch(`/buildings/${numBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalFloors: 8 })
      .expect(409);

    // Creating a room as OCCUPIED or setting invalid roomType must be rejected
    await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: '101',
        floor: 1,
        roomType: 'Office',
        monthlyRate: 15000,
        status: 'OCCUPIED',
      })
      .expect(400);

    await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: '101',
        floor: 1,
        roomType: 'InvalidCustomType',
        monthlyRate: 15000,
        status: 'VACANT',
      })
      .expect(400);

    await request(server)
      .patch(`/rooms/${tenthFloorRoom.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'OCCUPIED' })
      .expect(400);

    // Deleting a vacant room allows reusing the same room number immediately
    await request(server)
      .delete(`/rooms/${tenthFloorRoom.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const reusedRoomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: numBuilding.id,
        roomNumber: '1102',
        floor: 11,
        roomType: 'Office',
        monthlyRate: 32000,
      })
      .expect(201);
    expect((reusedRoomRes.body as RoomRecord).roomNumber).toBe('1102');

    await request(server)
      .delete(`/buildings/${numBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Deleting an empty/unleased building allows reusing its building code
    const reusedBuildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kazanchis Annex Reused',
        code: numBuilding.code,
        address: 'Kazanchis, Addis Ababa',
        totalFloors: 5,
      })
      .expect(201);

    await request(server)
      .delete(`/buildings/${(reusedBuildingRes.body as BuildingRecord).id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // 2. Tenant & Document Upload (including business fields & delete cleanup)
    const tenantRes = await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        buildingId: building.id,
        fullName: 'Abebe Kebede',
        amharicName: 'አበበ ከበደ',
        brandName: 'Abebe Trading PLC',
        tinNumber: 'TIN-778899',
        contactPerson: 'Mekdes Abebe',
        phone: '+251911223344',
        secondaryPhone: '+251922334455',
        email: 'abebe@example.com',
        idNumber: 'ETH-8899',
        notes: 'Ground floor corner tenant',
      })
      .expect(201);
    const tenant = tenantRes.body as TenantRecord;
    expect(tenant.buildingId).toBe(building.id);
    expect(tenant.brandName).toBe('Abebe Trading PLC');
    expect(tenant.tinNumber).toBe('TIN-778899');
    expect(tenant.secondaryPhone).toBe('+251922334455');

    const tinSearchRes = await request(server)
      .get('/tenants?search=TIN-778899')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect((tinSearchRes.body as PaginatedResult<TenantRecord>).items).toHaveLength(1);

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

    const tempDocRes = await request(server)
      .post(`/tenants/${tenant.id}/documents`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        fileName: 'temp-note.txt',
        base64Data: Buffer.from('Temporary note').toString('base64'),
      })
      .expect(201);
    const tempDoc = tempDocRes.body as TenantDocumentRecord;
    expect(fs.existsSync(tempDoc.storedPath)).toBe(true);

    await request(server)
      .delete(`/tenants/${tenant.id}/documents/${tempDoc.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(fs.existsSync(tempDoc.storedPath)).toBe(false);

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

    const renewRes = await request(server)
      .post(`/leases/${lease.id}/renew`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        newEndDate: '2027-06-30',
        newMonthlyRent: 27000,
        notes: 'Annual adjustment on renewal',
      })
      .expect(200);
    const renewedLease = renewRes.body as LeaseRecord;
    expect(renewedLease.initialMonthlyRentCents).toBe(2_500_000);
    expect(renewedLease.monthlyRentCents).toBe(2_700_000);
    expect(renewedLease.renewals).toHaveLength(1);
    expect(renewedLease.renewals[0]).toMatchObject({
      previousMonthlyRentCents: 2_500_000,
      newMonthlyRentCents: 2_700_000,
      rentChangeCents: 200_000,
      notes: 'Annual adjustment on renewal',
    });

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
    expect(overview.tenantRoster[0]).toMatchObject({
      leaseId: lease.id,
      initialMonthlyRentCents: 2_500_000,
      monthlyRentCents: 2_700_000,
      renewalCount: 1,
      totalBilledCents: 2_700_000,
      totalPaidCents: 0,
      balanceCents: 2_700_000,
    });
    expect(overview.leaseRenewals).toHaveLength(1);
    expect(overview.leaseRenewals[0]).toMatchObject({
      leaseId: lease.id,
      previousMonthlyRentCents: 2_500_000,
      newMonthlyRentCents: 2_700_000,
      rentChangeCents: 200_000,
      notes: 'Annual adjustment on renewal',
    });

    const rosterExcelRes = await request(server)
      .post('/reports/export-excel')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ kind: 'tenant-roster', month: '2026-10' })
      .expect(200);
    const rosterExcel = rosterExcelRes.body as GeneratedDocumentResult;
    const { default: ExcelJS } = await import('exceljs');
    const rosterWorkbook = new ExcelJS.Workbook();
    await rosterWorkbook.xlsx.readFile(rosterExcel.filePath);
    expect(rosterWorkbook.worksheets).toHaveLength(2);
    const renewalsSheet = rosterWorkbook.worksheets[1]!;
    expect(renewalsSheet.name).toContain('Lease Renewal');
    const lastRow = renewalsSheet.lastRow!;
    // Previous Rent (col 8) & New Rent (col 9) must not sum stacked snapshots; Rent Change (col 10) uses SUM
    expect(lastRow.getCell(8).value).toBe('');
    expect(lastRow.getCell(9).value).toBe('');
    expect(lastRow.getCell(10).value).toHaveProperty('formula');

    const rosterPdfRes = await request(server)
      .post('/reports/export-pdf-html')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ kind: 'tenant-roster', month: '2026-10' })
      .expect(200);
    expect((rosterPdfRes.body as PdfTemplatePayload).html).toContain(
      'Annual adjustment on renewal',
    );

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
        roomType: 'Guest House',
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
        tinNumber: 'TIN-TEMP-01',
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

  it('supports building utilities, 15% VAT & withholding math, itemized billing, manual late-fee decisions, and invoice HTML', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const taxBuildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kazanchis Business Plaza',
        code: 'KBP-VAT',
        address: 'Kazanchis, Addis Ababa',
        totalFloors: 6,
        defaultVatEnabled: true,
        defaultWithholdingRatePercent: 2,
      })
      .expect(201);
    const taxBuilding = taxBuildingRes.body as BuildingRecord;
    expect(taxBuilding.defaultVatEnabled).toBe(true);
    expect(taxBuilding.defaultWithholdingRateBps).toBe(200);

    const internetTemplateRes = await request(server)
      .post(`/buildings/${taxBuilding.id}/utilities`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Fiber Internet',
        lineType: 'SERVICE_FEE',
        billingMode: 'FIXED',
        defaultAmount: 1500,
      })
      .expect(201);
    const internetTemplate = internetTemplateRes.body as UtilityTemplateRecord;
    expect(internetTemplate.defaultAmountCents).toBe(150_000);

    const electricityTemplateRes = await request(server)
      .post(`/buildings/${taxBuilding.id}/utilities`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Electricity',
        lineType: 'UTILITY',
        billingMode: 'PER_SQM',
        unitLabel: 'm²',
        unitRate: 15,
      })
      .expect(201);
    const electricityTemplate = electricityTemplateRes.body as UtilityTemplateRecord;
    expect(electricityTemplate.billingMode).toBe('PER_SQM');
    expect(electricityTemplate.unitLabel).toBe('m²');
    expect(electricityTemplate.unitRateCents).toBe(1_500);

    const templatesListRes = await request(server)
      .get(`/buildings/${taxBuilding.id}/utilities`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(templatesListRes.body as UtilityTemplateRecord[]).toHaveLength(2);

    const roomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: taxBuilding.id,
        roomNumber: '305',
        floor: 3,
        roomType: 'Office',
        sizeSqm: 50,
        monthlyRate: 10000,
      })
      .expect(201);
    const officeRoom = roomRes.body as RoomRecord;

    await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: taxBuilding.id,
        fullName: 'Selamawit Tekle',
        phone: '+251911556677',
      })
      .expect(400);

    const tenantRes = await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: taxBuilding.id,
        fullName: 'Selamawit Tekle',
        tinNumber: 'TIN-009911',
        phone: '+251911556677',
      })
      .expect(201);
    const officeTenant = tenantRes.body as TenantRecord;

    const leaseRes = await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roomId: officeRoom.id,
        tenantId: officeTenant.id,
        startDate: '2025-01-01',
        endDate: '2027-12-31',
        monthlyRent: 99999,
        deposit: 10000,
        billingDay: 31,
        vatEnabled: true,
        withholdingRatePercent: 2,
      })
      .expect(201);
    const officeLease = leaseRes.body as LeaseRecord;
    expect(officeLease.monthlyRentCents).toBe(1_000_000);
    expect(officeLease.billingDay).toBe(31);
    expect(officeLease.vatEnabled).toBe(true);
    expect(officeLease.withholdingRateBps).toBe(200);
    expect(officeLease.roomSizeSqm).toBe(50);
    expect(officeLease.utilities).toHaveLength(2);

    // Add a new building template with applyToActiveLeases=true and update Electricity rate with applyToActiveLeases=true
    await request(server)
      .post(`/buildings/${taxBuilding.id}/utilities`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Water Supply',
        lineType: 'UTILITY',
        billingMode: 'FIXED',
        defaultAmount: 500,
        applyToActiveLeases: true,
      })
      .expect(201);

    await request(server)
      .patch(`/utilities/${electricityTemplate.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        unitRate: 20,
        applyToActiveLeases: true,
      })
      .expect(200);

    const previewRes = await request(server)
      .get(`/finance/charges/preview?periodMonth=2025-12&buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const previewRows = previewRes.body as MonthlyBillingPreviewLeaseRow[];
    expect(previewRows).toHaveLength(1);
    const row = previewRows[0]!;
    expect(row.roomSizeSqm).toBe(50);
    expect(row.vatCents).toBe(150_000);
    expect(row.withholdingCents).toBe(20_000);
    expect(row.utilities).toHaveLength(3);

    const waterConfig = row.utilities.find((u) => u.name === 'Water Supply')!;
    const electricConfig = row.utilities.find((u) => u.name === 'Electricity')!;
    expect(waterConfig.fixedAmountCents).toBe(50_000);
    expect(electricConfig.billingMode).toBe('PER_SQM');
    expect(electricConfig.unitRateCents).toBe(2_000);

    // Also test updateLeaseBilling roundtrip preserves PER_SQM & m²
    const updatedLeaseRes = await request(server)
      .put(`/leases/${officeLease.id}/billing`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vatEnabled: true,
        withholdingRatePercent: 2,
        utilities: row.utilities.map((u) => ({
          utilityTemplateId: undefined,
          name: u.name,
          lineType: u.lineType,
          billingMode: u.billingMode,
          fixedAmount: u.fixedAmountCents / 100,
          unitLabel: u.unitLabel ?? undefined,
          unitRate: u.unitRateCents / 100,
          isEnabled: true,
        })),
      })
      .expect(200);
    const configuredLease = updatedLeaseRes.body as LeaseRecord;
    expect(configuredLease.utilities).toHaveLength(3);

    // Generate overdue 2025-12 charge using auto-calculated PER_SQM (50 m² * 18 ETB override = 900 ETB) + Fixed Water (500) + Fixed Internet (1500)
    const reElectric = configuredLease.utilities.find((u) => u.name === 'Electricity')!;
    await request(server)
      .post('/finance/charges/generate')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        periodMonth: '2025-12',
        buildingId: taxBuilding.id,
        overrides: [
          {
            leaseId: configuredLease.id,
            items: [
              {
                leaseUtilityConfigId: reElectric.id,
                label: 'Electricity',
                lineType: 'UTILITY',
                unitRate: 18,
              },
            ],
          },
        ],
      })
      .expect(200);

    const chargeListRes = await request(server)
      .get(`/finance/charges?leaseId=${configuredLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const decCharge = (chargeListRes.body as PaginatedResult<RentChargeRecord>).items[0]!;
    expect(decCharge.baseRentCents).toBe(1_000_000);
    expect(decCharge.vatCents).toBe(150_000);
    expect(decCharge.withholdingCents).toBe(20_000);
    // Utilities: 1500 Fixed Internet + 500 Fixed Water + 900 Electricity (50 m² * 18) = 2900 ETB (290_000 cents)
    expect(decCharge.utilitiesTotalCents).toBe(290_000);
    expect(decCharge.lateFeeCents).toBe(0);
    expect(decCharge.lateFeeDecision).toBe('PENDING');
    // Net total: 10,000 + 1,500 VAT - 200 WHT + 2,900 Utilities = 14,200 ETB (1_420_000 cents)
    expect(decCharge.amountCents).toBe(1_420_000);
    expect(decCharge.lineItems).toHaveLength(4);
    const elecLine = decCharge.lineItems.find((li) => li.label === 'Electricity')!;
    expect(elecLine.quantity).toBe(50);
    expect(elecLine.unitRateCents).toBe(1_800);
    expect(elecLine.amountCents).toBe(90_000);

    // Add and remove an extra cleaning fee line item; verify VAT stays strictly on Base Rent only
    const addedLineRes = await request(server)
      .post(`/finance/charges/${decCharge.id}/line-items`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Lobby Cleaning',
        lineType: 'SERVICE_FEE',
        amount: 200,
      })
      .expect(201);
    const withExtraLine = addedLineRes.body as RentChargeRecord;
    expect(withExtraLine.utilitiesTotalCents).toBe(310_000);
    expect(withExtraLine.vatCents).toBe(150_000);
    expect(withExtraLine.amountCents).toBe(1_440_000);
    const addedItemId = withExtraLine.lineItems.find((l) => l.label === 'Lobby Cleaning')!.id;

    const afterRemoveRes = await request(server)
      .delete(`/finance/charges/${decCharge.id}/line-items/${addedItemId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((afterRemoveRes.body as RentChargeRecord).amountCents).toBe(1_420_000);

    // Verify overdue prompt appears (no auto-applied late fee) and apply manually as Admin
    const promptsRes = await request(server)
      .get(`/finance/overdue-prompts?buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const prompts = promptsRes.body as OverdueChargePromptRecord[];
    expect(prompts.some((p) => p.chargeId === decCharge.id)).toBe(true);

    const dashboardRes = await request(server)
      .get(`/buildings/${taxBuilding.id}/dashboard`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (dashboardRes.body as BuildingDashboardOverview).pendingLateFeePrompts.some(
        (p) => p.chargeId === decCharge.id,
      ),
    ).toBe(true);

    const applyFeeRes = await request(server)
      .post(`/finance/charges/${decCharge.id}/late-fee`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 300, reason: 'Overdue penalty approved by Admin' })
      .expect(200);
    const withLateFee = applyFeeRes.body as RentChargeRecord;
    expect(withLateFee.lateFeeCents).toBe(30_000);
    expect(withLateFee.vatCents).toBe(150_000);
    expect(withLateFee.amountCents).toBe(1_450_000);
    expect(withLateFee.lateFeeDecision).toBe('APPLIED');

    // Generate 2025-11 overdue charge without overrides: PER_SQM Electricity auto-calculates 50 m² * 20 ETB = 1,000 ETB
    await request(server)
      .post('/finance/charges/generate')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ periodMonth: '2025-11', buildingId: taxBuilding.id })
      .expect(200);

    const leaseChargesAfterNov = await request(server)
      .get(`/finance/charges?leaseId=${configuredLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const novCharge = (leaseChargesAfterNov.body as PaginatedResult<RentChargeRecord>).items.find(
      (c) => c.periodMonth === '2025-11',
    )!;
    expect(novCharge.utilitiesTotalCents).toBe(300_000);
    const novElecLine = novCharge.lineItems.find((li) => li.label === 'Electricity')!;
    expect(novElecLine.quantity).toBe(50);
    expect(novElecLine.unitRateCents).toBe(2_000);
    expect(novElecLine.amountCents).toBe(100_000);

    const skipRes = await request(server)
      .post(`/finance/charges/${novCharge.id}/late-fee/skip`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Grace period granted' })
      .expect(200);
    expect((skipRes.body as RentChargeRecord).lateFeeDecision).toBe('SKIPPED');
    expect((skipRes.body as RentChargeRecord).lateFeeCents).toBe(0);

    const remainingPromptsRes = await request(server)
      .get(`/finance/overdue-prompts?buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(remainingPromptsRes.body as OverdueChargePromptRecord[]).toHaveLength(0);

    const invoiceRes = await request(server)
      .get(`/finance/charges/${decCharge.id}/invoice-html`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const invoicePayload = invoiceRes.body as PdfTemplatePayload;
    expect(invoicePayload.defaultFileName).toContain('2025-12');
    expect(invoicePayload.html).toContain('Fiber Internet');
    expect(invoicePayload.html).toContain('Water Supply');
    expect(invoicePayload.html).toContain('Electricity');
    expect(invoicePayload.html).toContain('50 m² ×');
    expect(invoicePayload.html).toContain('VAT');
  }, 30_000);
});
