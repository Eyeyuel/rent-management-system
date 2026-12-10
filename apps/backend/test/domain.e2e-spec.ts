import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import type {
  BackupResult,
  BatchPdfPayloadsResult,
  BuildingDashboardOverview,
  BuildingRecord,
  ExpenseListResult,
  ExpenseRecord,
  FinanceOverview,
  GeneratedDocumentResult,
  LeaseRecord,
  NotificationLogRecord,
  PaginatedResult,
  PaymentEntryListResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeListResult,
  RentChargeRecord,
  ReportsOverview,
  RestoreResult,
  RoomRecord,
  TenantDocumentRecord,
  TenantRecord,
  UpcomingPaymentReminderRecord,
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
    expect(lease.paymentFrequencyMonths).toBe(1);

    const singleLeaseRes = await request(server)
      .get(`/leases/${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect((singleLeaseRes.body as LeaseRecord).id).toBe(lease.id);
    expect((singleLeaseRes.body as LeaseRecord).leaseNumber).toBe(lease.leaseNumber);

    await request(server)
      .get('/leases/non-existent-lease-id')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(404);

    // 12 monthly invoices should be automatically created upon lease creation
    const initialChargesRes = await request(server)
      .get(`/finance/charges?leaseId=${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const initialCharges = (initialChargesRes.body as PaginatedResult<RentChargeRecord>).items;
    expect(initialCharges).toHaveLength(12);
    expect(initialCharges[0]?.amountCents).toBe(2_500_000);
    expect(initialCharges[0]?.cycleMonths).toBe(1);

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

    // Non-deleted inactive tenant (e.g. legacy historical tenant) can sign a new lease and is auto-reactivated;
    // deleted/archived tenants remain blocked with 404 Tenant not found.
    const returningBuildingRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Returning Tenant Annex',
        code: 'RTA-01',
        address: 'Bole, Addis Ababa',
        totalFloors: 2,
      })
      .expect(201);
    const returningBuilding = returningBuildingRes.body as BuildingRecord;

    const secondRoomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: returningBuilding.id,
        roomNumber: '102',
        floor: 1,
        roomType: 'Office',
        monthlyRate: 12000,
      })
      .expect(201);
    const secondRoom = secondRoomRes.body as RoomRecord;

    const returningTenantRes = await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        buildingId: returningBuilding.id,
        fullName: 'Returning Inactive Tenant',
        tinNumber: 'TIN-990011',
        phone: '+251911776655',
      })
      .expect(201);
    const returningTenant = returningTenantRes.body as TenantRecord;

    await request(server)
      .patch(`/tenants/${returningTenant.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(200);

    const returningLeaseRes = await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        roomId: secondRoom.id,
        tenantId: returningTenant.id,
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        monthlyRent: 12000,
        deposit: 0,
        billingDay: 1,
      })
      .expect(201);
    expect((returningLeaseRes.body as LeaseRecord).status).toBe('ACTIVE');

    const tenantsAfterReactivation = await request(server)
      .get(`/tenants?buildingId=${returningBuilding.id}&search=Returning`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(
      (tenantsAfterReactivation.body as PaginatedResult<TenantRecord>).items.find(
        (t) => t.id === returningTenant.id,
      )?.isActive,
    ).toBe(true);

    const archivedTenantRes = await request(server)
      .post('/tenants')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        buildingId: returningBuilding.id,
        fullName: 'Archived Blocked Tenant',
        tinNumber: 'TIN-990022',
        phone: '+251911776644',
      })
      .expect(201);
    const archivedTenant = archivedTenantRes.body as TenantRecord;

    await request(server)
      .delete(`/tenants/${archivedTenant.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const thirdRoomRes = await request(server)
      .post('/rooms')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        buildingId: returningBuilding.id,
        roomNumber: '103',
        floor: 1,
        roomType: 'Office',
        monthlyRate: 12000,
      })
      .expect(201);

    await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        roomId: (thirdRoomRes.body as RoomRecord).id,
        tenantId: archivedTenant.id,
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        monthlyRent: 12000,
      })
      .expect(404);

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

    // 4. Finance: Manual charge endpoints removed (404), auto-scheduled charges, payments, reversals & expenses
    await request(server)
      .post('/finance/charges/generate')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ periodMonth: '2026-10' })
      .expect(404);

    const chargesRes = await request(server)
      .get(`/finance/charges?leaseId=${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const allLeaseCharges = (chargesRes.body as PaginatedResult<RentChargeRecord>).items;
    expect(allLeaseCharges).toHaveLength(18); // 12 initial + 6 renewed
    const renewedFutureCharge = allLeaseCharges.find((c) => c.periodMonth === '2027-02')!;
    expect(renewedFutureCharge.amountCents).toBe(2_700_000);
    expect(renewedFutureCharge.status).toBe('OPEN');

    const charge = allLeaseCharges.find((c) => c.periodMonth === '2026-10')!;
    expect(charge.amountCents).toBe(2_500_000);
    expect(charge.status).toBe('OPEN');

    const payRes = await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'BANK_TRANSFER',
        bankName: 'Commercial Bank of Ethiopia',
        referenceNumber: 'CBE-9921',
        paidAt: '2026-10-02',
        depositDate: '2026-10-03',
        reason: 'Paid via CBE Bole branch',
      })
      .expect(201);
    const payment = payRes.body as PaymentEntryRecord;
    expect(payment.amountCents).toBe(2_500_000);
    expect(payment.bankName).toBe('Commercial Bank of Ethiopia');
    expect(payment.chequeNumber).toBeNull();
    expect(payment.depositDate?.slice(0, 10)).toBe('2026-10-03');
    expect(payment.paidAt.slice(0, 10)).toBe('2026-10-02');
    expect(payment.tenantTinNumber).toBe('TIN-778899');
    expect(payment.reason).toBe('Paid via CBE Bole branch');

    const bankSearchRes = await request(server)
      .get('/finance/payments?search=Commercial')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(
      (bankSearchRes.body as PaginatedResult<PaymentEntryRecord>).items.map((p) => p.id),
    ).toContain(payment.id);

    const chargesPaid = await request(server)
      .get(`/finance/charges?leaseId=${lease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const paidChargeAfter = (chargesPaid.body as PaginatedResult<RentChargeRecord>).items.find(
      (c) => c.id === charge.id,
    );
    expect(paidChargeAfter?.status).toBe('PAID');
    expect(paidChargeAfter?.tenantTinNumber).toBe('TIN-778899');

    const singleChargeRes = await request(server)
      .get(`/finance/charges/${charge.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const singleChargeBody = singleChargeRes.body as RentChargeRecord;
    expect(singleChargeBody.id).toBe(charge.id);
    expect(singleChargeBody.tenantTinNumber).toBe('TIN-778899');
    expect(singleChargeBody.lineItems.length).toBeGreaterThanOrEqual(1);
    expect(singleChargeBody.payments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: payment.id,
          entryNumber: payment.entryNumber,
          bankName: 'Commercial Bank of Ethiopia',
          referenceNumber: 'CBE-9921',
          isReversed: false,
        }),
      ]),
    );

    const paymentDetailRes = await request(server)
      .get(`/finance/payments/${payment.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const paymentDetail = paymentDetailRes.body as PaymentEntryRecord;
    expect(paymentDetail.id).toBe(payment.id);
    expect(paymentDetail.entryNumber).toBe(payment.entryNumber);
    expect(paymentDetail.tenantPhone).toBeTruthy();
    expect(paymentDetail.isReversed).toBe(false);
    expect(paymentDetail.reversalEntryId).toBeNull();
    expect(paymentDetail.reversalEntryNumber).toBeNull();

    const byChargeRes = await request(server)
      .get(`/finance/payments?chargeId=${charge.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(
      (byChargeRes.body as PaginatedResult<PaymentEntryRecord>).items.map((p) => p.id),
    ).toContain(payment.id);

    await request(server)
      .get('/finance/charges/non-existent-charge-id')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(404);

    await request(server)
      .get('/finance/payments/non-existent-payment-id')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(404);

    // Receipt HTML includes settlement bank, deposit date, TIN, and remark
    const receiptRes = await request(server)
      .get(`/finance/payments/${payment.id}/receipt-html`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const receiptHtml = (receiptRes.body as PdfTemplatePayload).html;
    expect(receiptHtml).toContain(payment.entryNumber);
    expect(receiptHtml).toContain('Commercial Bank of Ethiopia');
    expect(receiptHtml).toContain('CBE-9921');
    expect(receiptHtml).toContain('2026-10-03');
    expect(receiptHtml).toContain('TIN-778899');
    expect(receiptHtml).toContain('Paid via CBE Bole branch');

    const receiptAmRes = await request(server)
      .get(`/finance/payments/${payment.id}/receipt-html?lang=am`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const receiptAmHtml = (receiptAmRes.body as PdfTemplatePayload).html;
    expect(receiptAmHtml).toContain('የኪራይ አስተዳደር ስርዓት');
    expect(receiptAmHtml).toContain('የባንክ ዝውውር');

    // Paid Invoice HTML includes full payment & settlement details (EN/AM/TI) and Paid-Invoice filename
    const [paidInvEnRes, paidInvAmRes, paidInvTiRes, paidBatchInvRes] = await Promise.all([
      request(server)
        .get(`/finance/charges/${charge.id}/invoice-html`)
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200),
      request(server)
        .get(`/finance/charges/${charge.id}/invoice-html?lang=am`)
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200),
      request(server)
        .get(`/finance/charges/${charge.id}/invoice-html?lang=ti`)
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200),
      request(server)
        .post('/finance/charges/batch-invoice-html')
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ chargeIds: [charge.id] })
        .expect(200),
    ]);
    const paidInvEn = paidInvEnRes.body as PdfTemplatePayload;
    expect(paidInvEn.defaultFileName).toMatch(/^Paid-Invoice_/);
    expect(paidInvEn.html).toContain('RENT &amp; UTILITY STATEMENT (PAID)');
    expect(paidInvEn.html).toContain('Payment &amp; Settlement Details');
    expect(paidInvEn.html).toContain(payment.entryNumber);
    expect(paidInvEn.html).toContain('Commercial Bank of Ethiopia');
    expect(paidInvEn.html).toContain('CBE-9921');
    expect(paidInvEn.html).toContain('2026-10-03');
    expect(paidInvEn.html).toContain('Paid via CBE Bole branch');
    expect((paidInvAmRes.body as PdfTemplatePayload).html).toContain('የክፍያ እና ማጠናቀቂያ ዝርዝሮች');
    expect((paidInvAmRes.body as PdfTemplatePayload).html).toContain('CBE-9921');
    expect((paidInvTiRes.body as PdfTemplatePayload).html).toContain('ዝርዝር ክፍሊትን መፈጸምታን');
    expect((paidInvTiRes.body as PdfTemplatePayload).html).toContain('CBE-9921');
    expect((paidBatchInvRes.body as PdfTemplatePayload).html).toContain(payment.entryNumber);
    expect((paidBatchInvRes.body as PdfTemplatePayload).html).toContain(
      'Commercial Bank of Ethiopia',
    );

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
    expect(reversal.amountCents).toBe(-2_500_000);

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
    const reversedCharge = (
      chargesAfterReversal.body as PaginatedResult<RentChargeRecord>
    ).items.find((c) => c.id === charge.id);
    expect(reversedCharge?.status).toBe('OPEN');

    const reversedPaymentDetailRes = await request(server)
      .get(`/finance/payments/${payment.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    const reversedPaymentDetail = reversedPaymentDetailRes.body as PaymentEntryRecord;
    expect(reversedPaymentDetail.isReversed).toBe(true);
    expect(reversedPaymentDetail.reversalEntryId).toBe(reversal.id);
    expect(reversedPaymentDetail.reversalEntryNumber).toBe(reversal.entryNumber);

    const chargeWithReversalRes = await request(server)
      .get(`/finance/charges/${charge.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    expect((chargeWithReversalRes.body as RentChargeRecord).payments?.map((p) => p.id)).toEqual(
      expect.arrayContaining([payment.id, reversal.id]),
    );

    // Reject missing/incomplete method-specific fields and invalid depositDate; verify CHECK settlement persistence + search
    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'BANK_TRANSFER',
        paidAt: '2026-10-04',
      })
      .expect(400);

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'CHECK',
        bankName: 'Abyssinia Bank',
        paidAt: '2026-10-04',
      })
      .expect(400);

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'MOBILE_MONEY',
        paidAt: '2026-10-04',
      })
      .expect(400);

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'CASH',
      })
      .expect(400);

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'CASH',
        paidAt: '2026-10-04',
      })
      .expect(400);

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'CHECK',
        bankName: 'Abyssinia Bank',
        chequeNumber: 'CHQ-77881',
        paidAt: '2026-10-04',
        depositDate: '2026-10-05',
      })
      .expect(400);

    await request(server)
      .post('/finance/deposits')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        amount: 10000,
        paymentMethod: 'BANK_TRANSFER',
        paidAt: '2026-10-04',
      })
      .expect(400);

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'CHECK',
        bankName: 'Abyssinia Bank',
        chequeNumber: 'CHQ-77881',
        referenceNumber: 'CHK-REF-77881',
        paidAt: '2026-10-04',
        depositDate: 'not-a-valid-date',
      })
      .expect(400);

    const checkPayRes = await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        leaseId: lease.id,
        chargeId: charge.id,
        amount: 25000,
        paymentMethod: 'CHECK',
        bankName: 'Abyssinia Bank',
        chequeNumber: 'CHQ-77881',
        referenceNumber: 'CHK-REF-77881',
        paidAt: '2026-10-04',
        depositDate: '2026-10-05',
      })
      .expect(201);
    const checkPayment = checkPayRes.body as PaymentEntryRecord;
    expect(checkPayment.bankName).toBe('Abyssinia Bank');
    expect(checkPayment.chequeNumber).toBe('CHQ-77881');

    const chequeSearchRes = await request(server)
      .get('/finance/payments?search=CHQ-77881')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(
      (chequeSearchRes.body as PaginatedResult<PaymentEntryRecord>).items.map((p) => p.id),
    ).toContain(checkPayment.id);

    // Reverse cheque payment so downstream report totals stay clean
    await request(server)
      .post(`/finance/payments/${checkPayment.id}/reverse`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .send({ reason: 'Reset test ledger balance' })
      .expect(200);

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

    const expListRes = await request(server)
      .get(`/finance/expenses?buildingId=${building.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    const expList = expListRes.body as ExpenseListResult;
    expect(expList.summary?.voidedCount).toBeGreaterThanOrEqual(1);
    expect(expList.summary?.activeCount).toBe(expList.total - (expList.summary?.voidedCount ?? 0));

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
      totalBilledCents: 30_000_000, // 12 due monthly invoices in 2026 (2027 renewal invoices are scheduled future)
      totalPaidCents: 0,
      balanceCents: 30_000_000,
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
    expect(dashboard.finance.totalBilledCents).toBe(30_000_000);
    expect(dashboard.finance.scheduledFutureCents).toBe(16_200_000);
    expect(dashboard.finance.scheduledChargeCount).toBe(6);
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

  it('supports building utilities, 15% VAT & withholding math, itemized billing, 10-day payment reminders, and invoice HTML', async () => {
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
        startDate: '2026-10-01',
        endDate: '2027-10-01',
        monthlyRent: 99999,
        deposit: 10000,
        billingDay: 31,
        paymentFrequencyMonths: 3,
        vatEnabled: true,
        withholdingRatePercent: 2,
      })
      .expect(201);
    const officeLease = leaseRes.body as LeaseRecord;
    expect(officeLease.monthlyRentCents).toBe(1_000_000);
    expect(officeLease.billingDay).toBe(31);
    expect(officeLease.paymentFrequencyMonths).toBe(3);
    expect(officeLease.vatEnabled).toBe(true);
    expect(officeLease.withholdingRateBps).toBe(200);
    expect(officeLease.roomSizeSqm).toBe(50);
    expect(officeLease.utilities).toHaveLength(2);

    // 12-month term with 3-month cycle auto-creates 4 quarterly invoices immediately
    const initialQuarterlyRes = await request(server)
      .get(`/finance/charges?leaseId=${officeLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const initialQuarterly = (initialQuarterlyRes.body as PaginatedResult<RentChargeRecord>).items;
    expect(initialQuarterly).toHaveLength(4);
    expect(initialQuarterly[0]?.cycleMonths).toBe(3);
    expect(initialQuarterly[0]?.baseRentCents).toBe(3_000_000);
    expect(initialQuarterly[0]?.vatCents).toBe(450_000);
    expect(initialQuarterly[0]?.withholdingCents).toBe(60_000);

    // Add a new building template with applyToActiveLeases=true and update Electricity rate with applyToActiveLeases=true
    // This automatically recalculates future unpaid scheduled invoices on active leases!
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

    // Verify future scheduled invoice (2027-01) was recalculated with 3-mo utilities:
    // Fixed Internet (1500*3=4500) + Water (500*3=1500) + PER_SQM Elec (50m²*20*3=3000) = 9,000 ETB (900_000 cents)
    // Net total: 30,000 Base + 4,500 VAT - 600 WHT + 9,000 Utilities = 42,900 ETB (4_290_000 cents)
    const syncedChargesRes = await request(server)
      .get(`/finance/charges?leaseId=${officeLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const syncedCharges = (syncedChargesRes.body as PaginatedResult<RentChargeRecord>).items;
    const pastQuarterCharge = syncedCharges.find((c) => c.periodMonth === '2026-10')!;
    const futureQuarterCharge = syncedCharges.find((c) => c.periodMonth === '2027-01')!;

    expect(futureQuarterCharge.baseRentCents).toBe(3_000_000);
    expect(futureQuarterCharge.vatCents).toBe(450_000);
    expect(futureQuarterCharge.withholdingCents).toBe(60_000);
    expect(futureQuarterCharge.utilitiesTotalCents).toBe(900_000);
    expect(futureQuarterCharge.amountCents).toBe(4_290_000);
    const elecLine = futureQuarterCharge.lineItems.find((li) => li.label === 'Electricity')!;
    expect(elecLine.quantity).toBe(50);
    expect(elecLine.unitRateCents).toBe(2_000);
    expect(elecLine.amountCents).toBe(300_000);

    // Also test updateLeaseBilling roundtrip recalculates future unpaid invoices cleanly
    const syncedLeaseRes = await request(server)
      .get(`/leases?buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const syncedLease = (syncedLeaseRes.body as PaginatedResult<LeaseRecord>).items.find(
      (l) => l.id === officeLease.id,
    )!;
    expect(syncedLease.utilities).toHaveLength(3);

    await request(server)
      .put(`/leases/${officeLease.id}/billing`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vatEnabled: true,
        withholdingRatePercent: 2,
        utilities: syncedLease.utilities.map((u) => ({
          utilityTemplateId: u.utilityTemplateId ?? undefined,
          name: u.name,
          lineType: u.lineType,
          billingMode: u.billingMode,
          fixedAmount: u.fixedAmountCents / 100,
          unitLabel: u.unitLabel ?? undefined,
          unitRate: u.name === 'Electricity' ? 18 : u.unitRateCents / 100,
          isEnabled: true,
        })),
      })
      .expect(200);

    const afterBillingUpdateRes = await request(server)
      .get(`/finance/charges?leaseId=${officeLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const updatedFutureCharge = (
      afterBillingUpdateRes.body as PaginatedResult<RentChargeRecord>
    ).items.find((c) => c.periodMonth === '2027-01')!;
    // Electricity now 50m² * 18 ETB * 3 mo = 2,700 ETB -> Utilities total 8,700 ETB (870,000 cents), total 42,600 ETB (4,260,000 cents)
    expect(updatedFutureCharge.utilitiesTotalCents).toBe(870_000);
    expect(updatedFutureCharge.amountCents).toBe(4_260_000);

    // Add, edit, and remove an extra cleaning fee line item; verify VAT stays strictly on Base Rent only
    const addedLineRes = await request(server)
      .post(`/finance/charges/${updatedFutureCharge.id}/line-items`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Lobby Cleaning',
        lineType: 'SERVICE_FEE',
        amount: 200,
      })
      .expect(201);
    const withExtraLine = addedLineRes.body as RentChargeRecord;
    expect(withExtraLine.utilitiesTotalCents).toBe(890_000);
    expect(withExtraLine.vatCents).toBe(450_000);
    expect(withExtraLine.amountCents).toBe(4_280_000);
    const addedItemId = withExtraLine.lineItems.find((l) => l.label === 'Lobby Cleaning')!.id;
    const baseRentItemId = withExtraLine.lineItems.find((l) => l.lineType === 'BASE_RENT')!.id;

    // Editing BASE_RENT line item must be rejected with 400
    await request(server)
      .patch(`/finance/charges/${updatedFutureCharge.id}/line-items/${baseRentItemId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Hacked Base Rent',
        lineType: 'UTILITY',
        amount: 100,
      })
      .expect(400);

    // Inline-editing a utility/service fee line updates totals cleanly while keeping VAT on Base Rent only
    const updatedLineRes = await request(server)
      .patch(`/finance/charges/${updatedFutureCharge.id}/line-items/${addedItemId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Deep Cleaning & Lobby Care',
        lineType: 'UTILITY',
        amount: 350,
      })
      .expect(200);
    const withUpdatedLine = updatedLineRes.body as RentChargeRecord;
    expect(withUpdatedLine.utilitiesTotalCents).toBe(905_000);
    expect(withUpdatedLine.vatCents).toBe(450_000);
    expect(withUpdatedLine.amountCents).toBe(4_295_000);

    // Re-saving lease billing recalculates lease utilities while PRESERVING manual per-invoice lines
    await request(server)
      .put(`/leases/${officeLease.id}/billing`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        vatEnabled: true,
        withholdingRatePercent: 2,
        utilities: syncedLease.utilities.map((u) => ({
          utilityTemplateId: u.utilityTemplateId ?? undefined,
          name: u.name,
          lineType: u.lineType,
          billingMode: u.billingMode,
          fixedAmount: u.fixedAmountCents / 100,
          unitLabel: u.unitLabel ?? undefined,
          unitRate: u.name === 'Electricity' ? 18 : u.unitRateCents / 100,
          isEnabled: true,
        })),
      })
      .expect(200);

    const afterRecalcChargesRes = await request(server)
      .get(`/finance/charges?leaseId=${officeLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const chargeAfterRecalc = (
      afterRecalcChargesRes.body as PaginatedResult<RentChargeRecord>
    ).items.find((c) => c.id === updatedFutureCharge.id)!;
    expect(
      chargeAfterRecalc.lineItems.some((l) => l.id === addedItemId && l.amountCents === 35_000),
    ).toBe(true);
    expect(chargeAfterRecalc.amountCents).toBe(4_295_000);

    const afterRemoveRes = await request(server)
      .delete(`/finance/charges/${updatedFutureCharge.id}/line-items/${addedItemId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((afterRemoveRes.body as RentChargeRecord).amountCents).toBe(4_260_000);

    // Past-due charge stays untouched
    expect(pastQuarterCharge.status).toBe('OPEN');

    // Late-fee & manual charge preview/generate routes are permanently removed
    await request(server)
      .get(`/finance/overdue-prompts?buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    await request(server)
      .get(`/finance/charges/preview?periodMonth=2026-12&buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    await request(server)
      .post(`/finance/charges/${updatedFutureCharge.id}/late-fee`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 300, reason: 'No late fees allowed' })
      .expect(404);

    // Verify 10-day upcoming payment notifications, move-in paid toggle, scheduledFutureCents KPIs, & termination voiding
    const now = new Date();
    const soonDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 3),
    );
    const farDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 15),
    );
    const soonStartDate = new Date(
      Date.UTC(soonDate.getUTCFullYear(), soonDate.getUTCMonth() - 1, soonDate.getUTCDate()),
    );
    const farStartDate = new Date(
      Date.UTC(farDate.getUTCFullYear(), farDate.getUTCMonth() - 1, farDate.getUTCDate()),
    );
    const soonEndDate = new Date(
      Date.UTC(
        soonStartDate.getUTCFullYear(),
        soonStartDate.getUTCMonth() + 6,
        soonStartDate.getUTCDate(),
      ),
    );
    const farEndDate = new Date(
      Date.UTC(
        farStartDate.getUTCFullYear(),
        farStartDate.getUTCMonth() + 6,
        farStartDate.getUTCDate(),
      ),
    );

    const [soonRoomRes, farRoomRes, soonTenantRes, farTenantRes] = await Promise.all([
      request(server)
        .post('/rooms')
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          buildingId: taxBuilding.id,
          roomNumber: '102',
          floor: 1,
          roomType: 'Office',
          monthlyRate: 8000,
        })
        .expect(201),
      request(server)
        .post('/rooms')
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          buildingId: taxBuilding.id,
          roomNumber: '103',
          floor: 1,
          roomType: 'Office',
          monthlyRate: 8000,
        })
        .expect(201),
      request(server)
        .post('/tenants')
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          buildingId: taxBuilding.id,
          fullName: 'Dawit Bekele',
          tinNumber: 'TIN-009922',
          phone: '+251911556688',
        })
        .expect(201),
      request(server)
        .post('/tenants')
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          buildingId: taxBuilding.id,
          fullName: 'Hanna Tesfaye',
          tinNumber: 'TIN-009933',
          phone: '+251911556699',
        })
        .expect(201),
    ]);

    // Move-in paid with BANK_TRANSFER requires initialBankName and initialPaymentReference
    await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roomId: (soonRoomRes.body as RoomRecord).id,
        tenantId: (soonTenantRes.body as TenantRecord).id,
        startDate: soonStartDate.toISOString().slice(0, 10),
        endDate: soonEndDate.toISOString().slice(0, 10),
        deposit: 8000,
        billingDay: soonDate.getUTCDate(),
        paymentFrequencyMonths: 1,
        markFirstInvoicePaid: true,
        initialPaymentMethod: 'BANK_TRANSFER',
      })
      .expect(400);

    // Lease 1 started 1 month ago with billingDay = today + 3 days & markFirstInvoicePaid: true
    // -> Invoice #1 is already PAID; Invoice #2 is due in 3 days (shows immediately in 10-day reminders)
    const soonLeaseRes = await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roomId: (soonRoomRes.body as RoomRecord).id,
        tenantId: (soonTenantRes.body as TenantRecord).id,
        startDate: soonStartDate.toISOString().slice(0, 10),
        endDate: soonEndDate.toISOString().slice(0, 10),
        deposit: 8000,
        billingDay: soonDate.getUTCDate(),
        paymentFrequencyMonths: 1,
        markFirstInvoicePaid: true,
        initialPaymentMethod: 'BANK_TRANSFER',
        initialBankName: 'Commercial Bank of Ethiopia',
        initialPaymentReference: 'MOVE-IN-001',
      })
      .expect(201);
    const soonLease = soonLeaseRes.body as LeaseRecord;
    expect(soonLease.totalPaidCents).toBeGreaterThan(0);

    const soonMoveInPaymentsRes = await request(server)
      .get(`/finance/payments?leaseId=${soonLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((soonMoveInPaymentsRes.body as PaginatedResult<PaymentEntryRecord>).items[0]).toEqual(
      expect.objectContaining({
        paymentMethod: 'BANK_TRANSFER',
        bankName: 'Commercial Bank of Ethiopia',
        referenceNumber: 'MOVE-IN-001',
      }),
    );

    // Lease 2 next due date is in 15 days -> outside 10-day window
    const farLeaseRes = await request(server)
      .post('/leases')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roomId: (farRoomRes.body as RoomRecord).id,
        tenantId: (farTenantRes.body as TenantRecord).id,
        startDate: farStartDate.toISOString().slice(0, 10),
        endDate: farEndDate.toISOString().slice(0, 10),
        deposit: 8000,
        billingDay: farDate.getUTCDate(),
        paymentFrequencyMonths: 1,
      })
      .expect(201);
    const farLease = farLeaseRes.body as LeaseRecord;

    const remindersRes = await request(server)
      .get(`/finance/upcoming-reminders?buildingId=${taxBuilding.id}&days=10`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const reminders = remindersRes.body as UpcomingPaymentReminderRecord[];
    const soonReminder = reminders.find((r) => r.leaseId === soonLease.id);
    expect(soonReminder).toBeDefined();
    expect(soonReminder?.chargeId).toBeTruthy();
    expect(soonReminder?.daysUntilDue).toBe(3);
    expect(soonReminder?.urgency).toBe('DUE_SOON');
    expect(reminders.some((r) => r.leaseId === farLease.id)).toBe(false);

    // Verify Finance overview exposes scheduledFutureCents separately from due outstanding
    const finOverviewRes = await request(server)
      .get(`/finance/overview?buildingId=${taxBuilding.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const finOverview = finOverviewRes.body as FinanceOverview;
    expect(finOverview.scheduledFutureCents).toBeGreaterThan(0);
    expect(finOverview.scheduledChargeCount).toBeGreaterThan(0);
    expect(finOverview.expenseCount).toBeGreaterThanOrEqual(0);

    const dashboardRes = await request(server)
      .get(`/buildings/${taxBuilding.id}/dashboard`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (dashboardRes.body as BuildingDashboardOverview).upcomingPaymentReminders.some(
        (r) => r.leaseId === soonLease.id,
      ),
    ).toBe(true);

    // Partial payment (< exact full invoice total) must be rejected with 400
    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        leaseId: soonLease.id,
        chargeId: soonReminder!.chargeId,
        amount: Math.max(1, soonReminder!.outstandingCents / 200),
        paymentMethod: 'CASH',
        referenceNumber: 'CASH-PARTIAL-01',
        paidAt: '2026-12-01',
      })
      .expect(400);

    const paidSoonRes = await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        leaseId: soonLease.id,
        chargeId: soonReminder!.chargeId,
        amount: soonReminder!.outstandingCents / 100,
        paymentMethod: 'CASH',
        referenceNumber: 'CASH-SOON-01',
        paidAt: '2026-12-01',
      })
      .expect(201);
    const paidSoonEntryId = (paidSoonRes.body as { id: string }).id;

    // Paying an already-PAID invoice must be rejected with 400
    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        leaseId: soonLease.id,
        chargeId: soonReminder!.chargeId,
        amount: soonReminder!.outstandingCents / 100,
        paymentMethod: 'CASH',
        referenceNumber: 'CASH-DUP-01',
        paidAt: '2026-12-01',
      })
      .expect(400);

    // PAID invoices are locked and read-only: adding, editing, or deleting line items returns 400
    const paidChargeBeforeEditRes = await request(server)
      .get(`/finance/charges/${soonReminder!.chargeId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const paidChargeUtilLine = (paidChargeBeforeEditRes.body as RentChargeRecord).lineItems.find(
      (l) => l.lineType !== 'BASE_RENT',
    );
    const anyPaidLineId =
      paidChargeUtilLine?.id ?? (paidChargeBeforeEditRes.body as RentChargeRecord).lineItems[0]!.id;

    await request(server)
      .post(`/finance/charges/${soonReminder!.chargeId}/line-items`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Extra Key Replacement',
        lineType: 'SERVICE_FEE',
        amount: 500,
      })
      .expect(400);

    await request(server)
      .patch(`/finance/charges/${soonReminder!.chargeId}/line-items/${anyPaidLineId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Attempted Edit',
        lineType: 'UTILITY',
        amount: 300,
      })
      .expect(400);

    await request(server)
      .delete(`/finance/charges/${soonReminder!.chargeId}/line-items/${anyPaidLineId}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // Reversing payment reopens the invoice so adjustments can be made, and future reversed-payment charges can recalculate
    await request(server)
      .post(`/finance/payments/${paidSoonEntryId}/reverse`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Reverse to add replacement key fee' })
      .expect(200);

    const extraOpenedLineRes = await request(server)
      .post(`/finance/charges/${soonReminder!.chargeId}/line-items`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'Extra Key Replacement',
        lineType: 'SERVICE_FEE',
        amount: 500,
      })
      .expect(201);
    expect((extraOpenedLineRes.body as RentChargeRecord).status).toBe('OPEN');
    expect((extraOpenedLineRes.body as RentChargeRecord).outstandingCents).toBe(
      soonReminder!.outstandingCents + 50_000,
    );

    // Re-pay the full revised invoice total to clear reminders
    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        leaseId: soonLease.id,
        chargeId: soonReminder!.chargeId,
        amount: (soonReminder!.outstandingCents + 50_000) / 100,
        paymentMethod: 'CASH',
        referenceNumber: 'CASH-SOON-02',
        paidAt: '2026-12-01',
      })
      .expect(201);

    const clearedRemindersRes = await request(server)
      .get(`/finance/upcoming-reminders?buildingId=${taxBuilding.id}&days=10`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (clearedRemindersRes.body as UpcomingPaymentReminderRecord[]).some(
        (r) => r.leaseId === soonLease.id,
      ),
    ).toBe(false);

    // Terminating a lease automatically VOIDS future unpaid OPEN invoices while preserving due/paid history
    await request(server)
      .post(`/leases/${farLease.id}/terminate`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Early exit test' })
      .expect(200);

    const farChargesAfterTermRes = await request(server)
      .get(`/finance/charges?leaseId=${farLease.id}`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const farCharges = (farChargesAfterTermRes.body as PaginatedResult<RentChargeRecord>).items;
    expect(farCharges.some((c) => c.status === 'VOID')).toBe(true);
    expect(farCharges[0]?.status).toBe('OPEN');

    const invoiceRes = await request(server)
      .get(`/finance/charges/${updatedFutureCharge.id}/invoice-html`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const invoicePayload = invoiceRes.body as PdfTemplatePayload;
    expect(invoicePayload.defaultFileName).toMatch(/^Rent-Notice_.*_2027-01_en\.pdf$/);
    expect(invoicePayload.html).toContain('RENT PAYMENT NOTICE');
    expect(invoicePayload.html).not.toContain('Payment &amp; Settlement Details');
    expect(invoicePayload.html).toContain('Dear ');
    expect(invoicePayload.html).toContain('5 to 10 days');
    expect(invoicePayload.html).toContain('Sub-Total');
    expect(invoicePayload.html).toContain('Authorized Signature');
    expect(invoicePayload.html).toContain('Fiber Internet');
    expect(invoicePayload.html).toContain('Water Supply');
    expect(invoicePayload.html).toContain('Electricity');
    expect(invoicePayload.html).toContain('50 m² ×');
    expect(invoicePayload.html).toContain('3 mo');
    expect(invoicePayload.html).toContain('VAT');

    const [invoiceAmRes, invoiceTiRes] = await Promise.all([
      request(server)
        .get(`/finance/charges/${updatedFutureCharge.id}/invoice-html?lang=am`)
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200),
      request(server)
        .get(`/finance/charges/${updatedFutureCharge.id}/invoice-html?lang=ti`)
        .set(API_HEADERS.appToken, appToken)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200),
    ]);
    expect((invoiceAmRes.body as PdfTemplatePayload).html).toContain('የኪራይ ክፍያ ማሳሰቢያ');
    expect((invoiceTiRes.body as PdfTemplatePayload).html).toContain('መዘኻኸሪ ክፍሊት ክራይ');

    // Verify default Action Priority sort places all OPEN charges (dueDate asc) before PAID and VOID
    const priorityChargesRes = await request(server)
      .get(`/finance/charges?buildingId=${taxBuilding.id}&page=1&pageSize=50`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const priorityCharges = (priorityChargesRes.body as RentChargeListResult).items;
    const statusRanks = priorityCharges.map((c) =>
      c.status === 'OPEN' ? 0 : c.status === 'PAID' ? 1 : 2,
    );
    for (let idx = 1; idx < statusRanks.length; idx += 1) {
      expect(statusRanks[idx]!).toBeGreaterThanOrEqual(statusRanks[idx - 1]!);
    }
    const openDates = priorityCharges
      .filter((c) => c.status === 'OPEN')
      .map((c) => new Date(c.dueDate).getTime());
    for (let idx = 1; idx < openDates.length; idx += 1) {
      expect(openDates[idx]!).toBeGreaterThanOrEqual(openDates[idx - 1]!);
    }

    // Verify server-side charge bucket filters, facet counts, summaries, pagination & batch notices PDF
    const overduePagedRes = await request(server)
      .get(`/finance/charges?buildingId=${taxBuilding.id}&bucket=overdue&page=1&pageSize=1`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const overduePaged = overduePagedRes.body as RentChargeListResult;
    expect(overduePaged.items).toHaveLength(1);
    expect(overduePaged.items[0]?.tenantPhone).toBeTruthy();
    expect(overduePaged.counts).toBeDefined();
    expect(overduePaged.counts!.overdue).toBeGreaterThanOrEqual(1);
    expect(overduePaged.counts!.paid).toBeGreaterThanOrEqual(1);
    expect(overduePaged.counts!.void).toBeGreaterThanOrEqual(1);
    expect(overduePaged.summary).toBeDefined();
    expect(overduePaged.summary!.totalOutstandingCents).toBeGreaterThan(0);

    const paidFilterRes = await request(server)
      .get(`/finance/charges?buildingId=${taxBuilding.id}&bucket=paid`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const paidFiltered = paidFilterRes.body as RentChargeListResult;
    expect(paidFiltered.items.length).toBeGreaterThanOrEqual(1);
    expect(paidFiltered.items.every((c) => c.status === 'PAID')).toBe(true);

    const cashPaymentsRes = await request(server)
      .get(`/finance/payments?buildingId=${taxBuilding.id}&entryType=PAYMENT&paymentMethod=CASH`)
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const cashPayments = cashPaymentsRes.body as PaymentEntryListResult;
    expect(cashPayments.summary).toBeDefined();
    expect(cashPayments.summary!.paymentCount).toBeGreaterThanOrEqual(1);
    expect(cashPayments.summary!.totalNetAmountCents).toBeGreaterThan(0);
    expect(cashPayments.summary!.totalRentCollectedCents).toBe(
      cashPayments.summary!.totalNetAmountCents,
    );
    expect(cashPayments.summary!.totalDepositsHeldCents).toBe(0);

    const batchNoticesRes = await request(server)
      .post('/finance/charges/batch-invoice-html')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chargeIds: [pastQuarterCharge.id, updatedFutureCharge.id], context: 'due-soon' })
      .expect(200);
    const batchPayload = batchNoticesRes.body as PdfTemplatePayload;
    expect(batchPayload.defaultFileName).toMatch(
      /^Payment-Notices_Due-Soon_2-Notices_.*_\d{4}-\d{2}-\d{2}_en\.pdf$/,
    );
    expect(batchPayload.html.match(/<section class="notice-page">/g)).toHaveLength(2);

    const batchItemsRes = await request(server)
      .post('/finance/charges/batch-invoice-items?lang=am')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chargeIds: [pastQuarterCharge.id, updatedFutureCharge.id] })
      .expect(200);
    const batchItems = batchItemsRes.body as BatchPdfPayloadsResult;
    expect(batchItems.items).toHaveLength(2);
    expect(batchItems.items[0]!.defaultFileName).toMatch(/^Rent-Notice_.*_am\.pdf$/);
    expect(batchItems.items[0]!.html).toContain('የኪራይ ክፍያ ማሳሰቢያ');

    const paymentIds = cashPayments.items.map((p) => p.id);
    const batchReceiptItemsRes = await request(server)
      .post('/finance/payments/batch-receipt-items')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentIds })
      .expect(200);
    const batchReceiptItems = batchReceiptItemsRes.body as BatchPdfPayloadsResult;
    expect(batchReceiptItems.items).toHaveLength(paymentIds.length);
    expect(batchReceiptItems.items[0]!.defaultFileName).toMatch(/^Receipt_.*_en\.pdf$/);

    const batchReceiptsCombinedRes = await request(server)
      .post('/finance/payments/batch-receipt-html')
      .set(API_HEADERS.appToken, appToken)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentIds })
      .expect(200);
    const batchReceiptsCombined = batchReceiptsCombinedRes.body as PdfTemplatePayload;
    expect(batchReceiptsCombined.html.match(/<section class="receipt-page">/g)).toHaveLength(
      paymentIds.length,
    );
  }, 30_000);
});
