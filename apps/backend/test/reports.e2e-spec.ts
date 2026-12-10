import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import type {
  BatchGeneratedDocumentsResult,
  BuildingRecord,
  DetailedAccrualReport,
  ExcelInspectionResult,
  GeneratedDocumentResult,
  LeaseRecord,
  ManagementReportsOverview,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
  ReportsOverview,
  RoomRecord,
  TenantRecord,
} from '@rent/shared-types';
import ExcelJS from 'exceljs';
import { fileTypeFromBuffer } from 'file-type';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { resetBackendConfigForTests } from '../src/config/env.js';

describe('Document Generation Reports (e2e)', () => {
  let app: INestApplication;
  let tempRoot: string;
  let sessionToken: string;
  const originalEnv = { ...process.env };
  const testToken = 'reports-e2e-token';

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-reports-e2e-'));
    const dbDir = path.join(tempRoot, 'database');
    const exportsDir = path.join(tempRoot, 'exports');
    fs.mkdirSync(dbDir, { recursive: true });
    fs.mkdirSync(exportsDir, { recursive: true });

    const dbFile = path.join(dbDir, 'app.db').replace(/\\/g, '/');

    resetBackendConfigForTests();
    process.env.NODE_ENV = 'test';
    process.env.API_TOKEN = testToken;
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
      .set(API_HEADERS.appToken, testToken)
      .send({
        fullName: 'Reports Admin',
        username: 'reportsadmin',
        password: 'StrongPassword123',
      })
      .expect(201);

    sessionToken = setupRes.body.token as string;
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
    resetBackendConfigForTests();
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('rejects report generation without a valid user session', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    await request(server)
      .post('/reports/sample-excel')
      .set(API_HEADERS.appToken, testToken)
      .expect(401);
  });

  it('generates and inspects a styled .xlsx workbook via ExcelJS and file-type', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const exportRes = await request(server)
      .post('/reports/sample-excel')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    const generated = exportRes.body as GeneratedDocumentResult;
    expect(generated.fileName).toMatch(/^Sample-Report_\d{4}-\d{2}-\d{2}_en\.xlsx$/);
    expect(fs.existsSync(generated.filePath)).toBe(true);
    expect(generated.sizeBytes).toBeGreaterThan(0);

    const fileBytes = fs.readFileSync(generated.filePath);
    const detected = await fileTypeFromBuffer(new Uint8Array(fileBytes));
    expect(detected?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(generated.filePath);
    const sheet = workbook.getWorksheet('System Summary');
    expect(sheet).toBeDefined();
    expect(sheet?.getCell('D5').value).toMatchObject({
      formula: 'SUM(D2:D4)',
    });

    const inspectRes = await request(server)
      .post('/reports/sample-excel-inspect')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ filePath: generated.filePath })
      .expect(200);

    const inspection = inspectRes.body as ExcelInspectionResult;
    expect(inspection.fileName).toBe(generated.fileName);
    expect(inspection.sheetNames).toEqual(['System Summary']);
    expect(inspection.rowCount).toBe(5);
  });

  it('generates a valid .docx file via docx and verifies signature with file-type', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const wordRes = await request(server)
      .post('/reports/sample-word')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    const generated = wordRes.body as GeneratedDocumentResult;
    expect(generated.fileName).toMatch(/^Sample-Notice_\d{4}-\d{2}-\d{2}_en\.docx$/);
    expect(fs.existsSync(generated.filePath)).toBe(true);

    const fileBytes = fs.readFileSync(generated.filePath);
    const detected = await fileTypeFromBuffer(new Uint8Array(fileBytes));
    expect(detected?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
  });

  it('returns standalone printable HTML without app navigation chrome for PDF generation', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];
    const pdfRes = await request(server)
      .post('/reports/sample-pdf-html')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    const payload = pdfRes.body as PdfTemplatePayload;
    expect(payload.defaultFileName).toMatch(/^Sample-Statement_\d{4}-\d{2}-\d{2}_en\.pdf$/);
    expect(payload.html).toContain('@page');
    expect(payload.html).toContain('Rent Management System — Sample Statement');
    expect(payload.html).toContain('Reports Admin');
  });

  it('localizes printable PDF HTML and Excel exports for Amharic and Tigrinya locales', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const amPdfRes = await request(server)
      .post('/reports/sample-pdf-html')
      .set(API_HEADERS.appToken, testToken)
      .set(API_HEADERS.locale, 'am')
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    const amPayload = amPdfRes.body as PdfTemplatePayload;
    expect(amPayload.defaultFileName).toMatch(/^Sample-Statement_\d{4}-\d{2}-\d{2}_am\.pdf$/);
    expect(amPayload.html).toContain('<html lang="am">');
    expect(amPayload.html).toContain('Noto Sans Ethiopic');
    expect(amPayload.html).toContain('የኪራይ አስተዳደር ስርዓት — ናሙና መግለጫ');

    const tiPdfRes = await request(server)
      .post('/reports/sample-pdf-html')
      .set(API_HEADERS.appToken, testToken)
      .set(API_HEADERS.locale, 'ti')
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    const tiPayload = tiPdfRes.body as PdfTemplatePayload;
    expect(tiPayload.html).toContain('<html lang="ti">');
    expect(tiPayload.html).toContain('ስርዓት ምምሕዳር ክራይ — ናሙና መግለጺ');

    const amExcelRes = await request(server)
      .post('/reports/sample-excel')
      .set(API_HEADERS.appToken, testToken)
      .set(API_HEADERS.locale, 'am')
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);

    const amGenerated = amExcelRes.body as GeneratedDocumentResult;
    expect(amGenerated.fileName).toMatch(/^Sample-Report_\d{4}-\d{2}-\d{2}_am\.xlsx$/);
    const amWorkbook = new ExcelJS.Workbook();
    await amWorkbook.xlsx.readFile(amGenerated.filePath);
    expect(amWorkbook.getWorksheet('የስርዓት ማጠቃለያ')).toBeDefined();
  });

  it('computes multi-building Management Reports (Uncollected+Litigation, Rent Collected+Bank/Deposit, Expected vs Collected) and exports Excel, Word, and PDF in EN/AM/TI', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const b1Res = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        name: 'Nega City Mall',
        code: 'NEGA',
        address: 'Piazza, Addis Ababa',
        totalFloors: 6,
      })
      .expect(201);
    const b1 = b1Res.body as BuildingRecord;

    const b2Res = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ name: 'CMC Residence', code: 'CMC', address: 'CMC, Addis Ababa', totalFloors: 5 })
      .expect(201);
    const b2 = b2Res.body as BuildingRecord;

    const [r1Res, r2Res] = await Promise.all([
      request(server)
        .post('/rooms')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: b1.id,
          roomNumber: '101',
          floor: 1,
          roomType: 'Office',
          sizeSqm: 50,
          monthlyRate: 20000,
        })
        .expect(201),
      request(server)
        .post('/rooms')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: b2.id,
          roomNumber: '405',
          floor: 4,
          roomType: 'Guest House',
          sizeSqm: 120,
          monthlyRate: 30000,
        })
        .expect(201),
    ]);
    const r1 = r1Res.body as RoomRecord;
    const r2 = r2Res.body as RoomRecord;

    const [t1Res, t2Res] = await Promise.all([
      request(server)
        .post('/tenants')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: b1.id,
          fullName: 'Gashaw Wondmu',
          brandName: 'Gashaw Trading PLC',
          tinNumber: '0011223344',
          phone: '+251911000111',
        })
        .expect(201),
      request(server)
        .post('/tenants')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: b2.id,
          fullName: 'Abdulaziz Seid',
          tinNumber: '0022334455',
          phone: '+251911000222',
        })
        .expect(201),
    ]);
    const t1 = t1Res.body as TenantRecord;
    const t2 = t2Res.body as TenantRecord;

    const [l1Res, l2Res] = await Promise.all([
      request(server)
        .post('/leases')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          roomId: r1.id,
          tenantId: t1.id,
          startDate: '2026-10-01',
          endDate: '2027-04-01',
          monthlyRent: 20000,
          deposit: 20000,
          billingDay: 1,
          paymentFrequencyMonths: 3,
          vatEnabled: true,
          withholdingRatePercent: 0,
        })
        .expect(201),
      request(server)
        .post('/leases')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          roomId: r2.id,
          tenantId: t2.id,
          startDate: '2026-10-01',
          endDate: '2027-04-01',
          monthlyRent: 30000,
          deposit: 30000,
          billingDay: 1,
          paymentFrequencyMonths: 3,
          vatEnabled: true,
          withholdingRatePercent: 0,
        })
        .expect(201),
    ]);
    const l1 = l1Res.body as LeaseRecord;
    const l2 = l2Res.body as LeaseRecord;

    const c1Res = await request(server)
      .get(`/finance/charges?leaseId=${l1.id}&page=1&pageSize=20`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const l1FirstCharge = (c1Res.body as PaginatedResult<RentChargeRecord>).items[0]!;

    await request(server)
      .post('/finance/payments')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        leaseId: l1.id,
        chargeId: l1FirstCharge.id,
        amount: l1FirstCharge.outstandingCents / 100,
        paymentMethod: 'BANK_TRANSFER',
        bankName: 'Commercial Bank of Ethiopia',
        referenceNumber: 'FT-NEGA-01',
        paidAt: '2026-12-03',
        depositDate: '2026-12-03',
      })
      .expect(201);

    const depRes = await request(server)
      .post('/finance/deposits')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        leaseId: l2.id,
        amount: 30000,
        paymentMethod: 'BANK_TRANSFER',
        bankName: 'Awash Bank',
        referenceNumber: 'DEP-CMC-01',
        paidAt: '2026-12-04',
        depositDate: '2026-12-04',
        reason: 'Lease guarantee deposit',
      })
      .expect(201);
    const depEntry = depRes.body as PaymentEntryRecord;
    expect(depEntry.entryType).toBe('DEPOSIT');

    const leaseAfterDepositRes = await request(server)
      .get(`/leases/${l2.id}`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const leaseAfterDeposit = leaseAfterDepositRes.body as LeaseRecord;
    expect(leaseAfterDeposit.depositsCollectedCents).toBe(3_000_000);
    expect(leaseAfterDeposit.totalPaidCents).toBe(0);

    const legacyOverviewRes = await request(server)
      .get('/reports/overview?fromMonth=2026-10&toMonth=2026-12')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const legacyOverview = legacyOverviewRes.body as ReportsOverview;
    expect(
      legacyOverview.summary.totalBaseRentCents +
        legacyOverview.summary.totalVatCents -
        legacyOverview.summary.totalWithholdingCents +
        legacyOverview.summary.totalUtilitiesCents,
    ).toBe(legacyOverview.summary.totalBilledCents);
    expect(
      legacyOverview.summary.totalCollectedCents - legacyOverview.summary.totalExpensesCents,
    ).toBe(legacyOverview.summary.netOperatingCents);
    expect(legacyOverview.monthlyTrend.length).toBe(3);
    expect(legacyOverview.monthlyTrend.reduce((s, m) => s + m.billedCents, 0)).toBe(
      legacyOverview.summary.totalBilledCents,
    );
    expect(legacyOverview.monthlyTrend.reduce((s, m) => s + m.collectedCents, 0)).toBe(
      legacyOverview.summary.totalCollectedCents,
    );
    expect(legacyOverview.monthlyTrend.reduce((s, m) => s + m.expensesCents, 0)).toBe(
      legacyOverview.summary.totalExpensesCents,
    );
    expect(legacyOverview.monthlyTrend.reduce((s, m) => s + m.netOperatingCents, 0)).toBe(
      legacyOverview.summary.netOperatingCents,
    );
    expect(legacyOverview.summary.expenseEntryCount).toBeGreaterThanOrEqual(0);
    const l2Roster = legacyOverview.tenantRoster.find((row) => row.leaseId === l2.id);
    expect(l2Roster).toBeDefined();
    expect(l2Roster?.totalPaidCents).toBe(0);

    // All-Time overview & PDF export for b1
    const allTimeOverviewRes = await request(server)
      .get(`/reports/overview?allTime=true&buildingId=${b1.id}`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const allTimeOverview = allTimeOverviewRes.body as ReportsOverview;
    const expectedCurrentMonth = new Date().toISOString().slice(0, 7);
    expect(allTimeOverview.appliedFilters.allTime).toBe(true);
    expect(allTimeOverview.toMonth).toBe(expectedCurrentMonth);
    expect(allTimeOverview.fromMonth).toBe(
      expectedCurrentMonth >= '2026-10' ? '2026-10' : expectedCurrentMonth,
    );

    const allTimePdfRes = await request(server)
      .post('/reports/export-pdf-html?lang=en')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        kind: 'collection-summary',
        buildingId: b1.id,
        allTime: true,
      })
      .expect(200);
    const allTimePdf = allTimePdfRes.body as PdfTemplatePayload;
    expect(allTimePdf.defaultFileName).toContain('All-Time');
    expect(allTimePdf.html).toContain('All Time');

    const litRes = await request(server)
      .patch(`/leases/${l2.id}/litigation`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        isUnderLitigation: true,
        litigationSince: '2026-11-15',
        litigationNotes: 'Court filing #442',
      })
      .expect(200);
    expect((litRes.body as LeaseRecord).isUnderLitigation).toBe(true);

    const mgmtRes = await request(server)
      .get(
        '/reports/management?asOfDate=2026-12-10&fromDate=2026-12-01&toDate=2026-12-10&expectedMonth=2026-10',
      )
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const mgmt = mgmtRes.body as ManagementReportsOverview;

    expect(mgmt.uncollected.litigationCount).toBe(1);
    expect(mgmt.uncollected.totalUnderLitigationCents).toBeGreaterThan(0);
    expect(mgmt.uncollected.grandTotalCents).toBe(
      mgmt.uncollected.totalUnpaidCents + mgmt.uncollected.totalUnderLitigationCents,
    );

    expect(mgmt.collected.totalRentCollectedCents).toBe(l1FirstCharge.amountCents);
    expect(mgmt.collected.totalGuaranteeCents).toBe(3_000_000);
    expect(mgmt.collected.grandTotalCents).toBe(l1FirstCharge.amountCents + 3_000_000);
    expect(mgmt.collected.bankBreakdown.map((b) => b.bankName)).toEqual(
      expect.arrayContaining(['Commercial Bank of Ethiopia', 'Awash Bank']),
    );

    expect(mgmt.expected.buildings).toHaveLength(2);
    expect(mgmt.expected.totalCollectedCents).toBe(l1FirstCharge.amountCents);
    expect(mgmt.expected.totalRemainingCents).toBeGreaterThan(0);

    // Historical asOfDate (before 2026-12-03 payment) must NOT deduct future payments
    const historicalMgmtRes = await request(server)
      .get('/reports/management?asOfDate=2026-12-02')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const historicalMgmt = historicalMgmtRes.body as ManagementReportsOverview;
    expect(historicalMgmt.uncollected.totalUnpaidCents).toBeGreaterThanOrEqual(
      l1FirstCharge.amountCents,
    );

    // Server-side status filters synchronize KPIs and rows
    const litMgmtRes = await request(server)
      .get('/reports/management?asOfDate=2026-12-10&uncollectedStatus=litigation')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const litMgmt = litMgmtRes.body as ManagementReportsOverview;
    expect(litMgmt.uncollected.totalUnpaidCents).toBe(0);
    expect(litMgmt.uncollected.overdueTenantCount).toBe(litMgmt.uncollected.litigationCount);
    expect(litMgmt.uncollected.totalUnderLitigationCents).toBe(litMgmt.uncollected.grandTotalCents);
    expect(litMgmt.uncollected.statusCounts).toBeDefined();
    expect(litMgmt.uncollected.statusCounts!.litigation).toBe(litMgmt.uncollected.litigationCount);
    expect(litMgmt.uncollected.statusCounts!.all).toBeGreaterThanOrEqual(
      litMgmt.uncollected.statusCounts!.litigation,
    );

    const collectedExpectedRes = await request(server)
      .get('/reports/management?expectedMonth=2026-10&expectedStatus=collected')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const collectedExpected = collectedExpectedRes.body as ManagementReportsOverview;
    expect(collectedExpected.expected.totalRemainingCents).toBe(0);
    expect(collectedExpected.expected.totalCollectedCents).toBe(
      collectedExpected.expected.totalExpectedCents,
    );
    expect(collectedExpected.expected.statusCounts).toBeDefined();
    expect(collectedExpected.expected.statusCounts!.collected).toBe(
      collectedExpected.expected.collectedCount,
    );

    // Excel multi-tab export with dynamic =SUM(...) formulas
    const excelRes = await request(server)
      .post('/reports/management/export-excel?lang=en')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        kind: 'rent-collected',
        fromDate: '2026-12-01',
        toDate: '2026-12-10',
      })
      .expect(200);
    const excelDoc = excelRes.body as GeneratedDocumentResult;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(excelDoc.filePath);
    expect(wb.getWorksheet('Summary')).toBeDefined();
    const ncmSheet = wb.getWorksheet('Nega City Mall');
    expect(ncmSheet).toBeDefined();
    expect(wb.getWorksheet('CMC Residence')).toBeDefined();
    expect(wb.getWorksheet('Bank Deposit Summary')).toBeDefined();

    let hasDynamicSumFormula = false;
    ncmSheet?.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.formula === 'string' && cell.formula.includes('SUM(')) {
          hasDynamicSumFormula = true;
        }
      });
    });
    expect(hasDynamicSumFormula).toBe(true);

    // Word landscape export in Amharic
    const wordRes = await request(server)
      .post('/reports/management/export-word?lang=am')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        kind: 'uncollected-accrual',
        asOfDate: '2026-12-10',
      })
      .expect(200);
    const wordDoc = wordRes.body as GeneratedDocumentResult;
    const wordBuf = fs.readFileSync(wordDoc.filePath);
    const detectedWord = await fileTypeFromBuffer(new Uint8Array(wordBuf));
    expect(detectedWord?.ext).toBe('docx');

    // PDF HTML export in Tigrinya
    const pdfRes = await request(server)
      .post('/reports/management/export-pdf-html?lang=ti')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        kind: 'expected-vs-collected',
        expectedMonth: '2026-10',
      })
      .expect(200);
    const pdfPayload = pdfRes.body as PdfTemplatePayload;
    expect(pdfPayload.html).toContain('<html lang="ti">');
    expect(pdfPayload.html).toContain('ዝጽበን ዝተኣከበን ጸብጻብ');

    // Reversing a DEPOSIT zeroes out collected guarantees without distorting paid rent balances
    await request(server)
      .post(`/finance/payments/${depEntry.id}/reverse`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ reason: 'Entered on wrong lease' })
      .expect(200);

    const leaseAfterRevRes = await request(server)
      .get(`/leases/${l2.id}`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const leaseAfterRev = leaseAfterRevRes.body as LeaseRecord;
    expect(leaseAfterRev.depositsCollectedCents).toBe(0);
    expect(leaseAfterRev.totalPaidCents).toBe(0);

    const mgmtAfterRevRes = await request(server)
      .get(
        '/reports/management?asOfDate=2026-12-10&fromDate=2026-12-01&toDate=2026-12-10&expectedMonth=2026-10',
      )
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const mgmtAfterRev = mgmtAfterRevRes.body as ManagementReportsOverview;
    expect(mgmtAfterRev.collected.totalGuaranteeCents).toBe(0);
    expect(mgmtAfterRev.collected.totalRentCollectedCents).toBe(l1FirstCharge.amountCents);
  }, 45_000);

  it('computes Detailed Accrual Statement with 30-day math, option toggles, filters, and EN/AM/TI Excel, Word, and PDF exports', async () => {
    const server = app.getHttpServer() as Parameters<typeof request>[0];

    const bldRes = await request(server)
      .post('/buildings')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({
        name: 'Accrual Plaza',
        code: 'ACC',
        address: 'Bole, Addis Ababa',
        totalFloors: 5,
      })
      .expect(201);
    const bld = bldRes.body as BuildingRecord;

    const [r1Res, r2Res] = await Promise.all([
      request(server)
        .post('/rooms')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: bld.id,
          roomNumber: '110',
          floor: 1,
          roomType: 'Shop',
          sizeSqm: 25,
          monthlyRate: 27780.43,
        })
        .expect(201),
      request(server)
        .post('/rooms')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: bld.id,
          roomNumber: '310',
          floor: 3,
          roomType: 'Office',
          sizeSqm: 100,
          monthlyRate: 50000,
        })
        .expect(201),
    ]);
    const r1 = r1Res.body as RoomRecord;
    const r2 = r2Res.body as RoomRecord;

    const [t1Res, t2Res] = await Promise.all([
      request(server)
        .post('/tenants')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: bld.id,
          fullName: 'Gashaw Wondmu',
          tinNumber: '0033445566',
          phone: '+251911334455',
        })
        .expect(201),
      request(server)
        .post('/tenants')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          buildingId: bld.id,
          fullName: 'Litigation Tenant PLC',
          tinNumber: '0044556677',
          phone: '+251911445566',
        })
        .expect(201),
    ]);
    const t1 = t1Res.body as TenantRecord;
    const t2 = t2Res.body as TenantRecord;

    const [l1Res, l2Res] = await Promise.all([
      request(server)
        .post('/leases')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          roomId: r1.id,
          tenantId: t1.id,
          startDate: '2026-10-01',
          endDate: '2027-04-01',
          deposit: 0,
          billingDay: 2,
          paymentFrequencyMonths: 3,
          vatEnabled: true,
          withholdingRatePercent: 0,
          utilities: [
            {
              name: 'Service Fee',
              lineType: 'SERVICE_FEE',
              billingMode: 'FIXED',
              fixedAmount: 1500,
              isEnabled: true,
            },
          ],
        })
        .expect(201),
      request(server)
        .post('/leases')
        .set(API_HEADERS.appToken, testToken)
        .set('Authorization', `Bearer ${sessionToken}`)
        .send({
          roomId: r2.id,
          tenantId: t2.id,
          startDate: '2026-09-01',
          endDate: '2027-03-01',
          deposit: 0,
          billingDay: 1,
          paymentFrequencyMonths: 1,
          vatEnabled: false,
          withholdingRatePercent: 0,
        })
        .expect(201),
    ]);
    const l1 = l1Res.body as LeaseRecord;
    const l2 = l2Res.body as LeaseRecord;

    await request(server)
      .patch(`/leases/${l2.id}/litigation`)
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ isUnderLitigation: true, litigationSince: '2026-11-20' })
      .expect(200);

    // Default options: includeServiceChargeInAccrual=false, capAccrualAtUnpaidTotal=true
    const baseRes = await request(server)
      .get(
        `/reports/detailed-accrual?asOfDate=2026-12-04&buildingId=${bld.id}&includeServiceChargeInAccrual=false&capAccrualAtUnpaidTotal=true`,
      )
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const baseReport = baseRes.body as DetailedAccrualReport;
    expect(baseReport.buildings).toHaveLength(1);
    const gRow = baseReport.buildings[0]!.rows.find((r) => r.leaseId === l1.id)!;
    expect(gRow).toBeDefined();
    expect(gRow.daysOverdue).toBe(64); // 2026-12-04 vs 2026-10-01 Invoice #1 dueDate -> 64 days
    expect(gRow.serviceChargeMonthlyCents).toBe(150_000);
    const expectedBaseAccrual = Math.round((gRow.pricePerMonthCents * gRow.daysOverdue) / 30);
    expect(gRow.accrualCents).toBe(Math.min(expectedBaseAccrual, gRow.nextInvoicesTotalCents));

    // With includeServiceChargeInAccrual=true and capAccrualAtUnpaidTotal=false
    const rawRes = await request(server)
      .get(
        `/reports/detailed-accrual?asOfDate=2026-12-04&buildingId=${bld.id}&includeServiceChargeInAccrual=true&capAccrualAtUnpaidTotal=false&litigationScope=exclude&floor=1&minDaysOverdue=10`,
      )
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const rawReport = rawRes.body as DetailedAccrualReport;
    expect(rawReport.totals.rowCount).toBe(1);
    const rawRow = rawReport.buildings[0]!.rows[0]!;
    expect(rawRow.leaseId).toBe(l1.id);
    expect(rawRow.rawAccrualCents).toBe(
      Math.round(((rawRow.pricePerMonthCents + 150_000) * rawRow.daysOverdue) / 30),
    );
    expect(rawRow.accrualCents).toBe(rawRow.rawAccrualCents);

    // Litigation-only filter
    const litOnlyRes = await request(server)
      .get(
        `/reports/detailed-accrual?asOfDate=2026-12-04&buildingId=${bld.id}&litigationScope=only`,
      )
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(200);
    const litOnly = litOnlyRes.body as DetailedAccrualReport;
    expect(litOnly.totals.rowCount).toBe(1);
    expect(litOnly.buildings[0]!.rows[0]!.leaseId).toBe(l2.id);

    // Excel export (merged group headers + dynamic SUM formulas)
    const excelRes = await request(server)
      .post('/reports/detailed-accrual/export-excel?lang=en')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ asOfDate: '2026-12-04', buildingId: bld.id, calendarMode: 'ec' })
      .expect(200);
    const excelDoc = excelRes.body as GeneratedDocumentResult;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(excelDoc.filePath);
    const ws = wb.getWorksheet('Accrual Plaza');
    expect(ws).toBeDefined();
    expect(ws!.getCell('K4').text).toBe('Unpaid Billed Invoices');
    let hasSumFormula = false;
    ws!.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.formula === 'string' && cell.formula.includes('SUM(')) {
          hasSumFormula = true;
        }
      });
    });
    expect(hasSumFormula).toBe(true);

    // Word export in Amharic
    const wordRes = await request(server)
      .post('/reports/detailed-accrual/export-word?lang=am')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ asOfDate: '2026-12-04', buildingId: bld.id })
      .expect(200);
    const wordDoc = wordRes.body as GeneratedDocumentResult;
    const detectedWord = await fileTypeFromBuffer(
      new Uint8Array(fs.readFileSync(wordDoc.filePath)),
    );
    expect(detectedWord?.ext).toBe('docx');

    // PDF HTML export in Tigrinya
    const pdfRes = await request(server)
      .post('/reports/detailed-accrual/export-pdf-html?lang=ti')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ asOfDate: '2026-12-04', buildingId: bld.id })
      .expect(200);
    const pdfPayload = pdfRes.body as PdfTemplatePayload;
    expect(pdfPayload.html).toContain('<html lang="ti">');
    expect(pdfPayload.html).toContain('Unpaid Billed');

    // Batch Word Overdue Notices & Lease Agreements (deduplicating duplicate leaseIds)
    const batchOverdueRes = await request(server)
      .post('/reports/overdue-notice-word/batch?lang=am')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ leaseIds: [l1.id, l2.id, l1.id] })
      .expect(200);
    const batchOverdue = batchOverdueRes.body as BatchGeneratedDocumentsResult;
    expect(batchOverdue.items).toHaveLength(2);
    expect(batchOverdue.items[0]!.fileName).toMatch(/^Overdue-Notice_.*_am\.docx$/);
    expect(fs.existsSync(batchOverdue.items[0]!.filePath)).toBe(true);

    const batchLeaseRes = await request(server)
      .post('/reports/lease-agreement-word/batch')
      .set(API_HEADERS.appToken, testToken)
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ leaseIds: [l1.id, l2.id] })
      .expect(200);
    const batchLease = batchLeaseRes.body as BatchGeneratedDocumentsResult;
    expect(batchLease.items).toHaveLength(2);
    expect(batchLease.items[0]!.fileName).toMatch(/^Lease-Agreement_.*_en\.docx$/);
    expect(fs.existsSync(batchLease.items[0]!.filePath)).toBe(true);
  }, 45_000);
});
