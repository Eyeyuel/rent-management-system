import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_HEADERS } from '@rent/shared-config';
import type {
  ExcelInspectionResult,
  GeneratedDocumentResult,
  PdfTemplatePayload,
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
    expect(generated.fileName.endsWith('.xlsx')).toBe(true);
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
    expect(generated.fileName.endsWith('.docx')).toBe(true);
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
    expect(payload.defaultFileName.endsWith('.pdf')).toBe(true);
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
    const amWorkbook = new ExcelJS.Workbook();
    await amWorkbook.xlsx.readFile(amGenerated.filePath);
    expect(amWorkbook.getWorksheet('የስርዓት ማጠቃለያ')).toBeDefined();
  });
});
