import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ReportsOverview } from '@rent/shared-types';
import ExcelJS from 'exceljs';
import { fileTypeFromBuffer } from 'file-type';
import { resetBackendConfigForTests } from '../../config/env.js';
import type { LeaseNoticeData } from '../../modules/reports/report-data.service.js';
import { ExcelDocumentService } from '../../services/excel-document.service.js';
import { PdfTemplateService } from '../../services/pdf-template.service.js';
import { WordDocumentService } from '../../services/word-document.service.js';
import { parseAppLanguage } from './backend-i18n.js';

describe('Backend i18n & Document Generators', () => {
  let tempRoot: string;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-i18n-unit-'));
    resetBackendConfigForTests();
    process.env.USER_DATA_PATH = tempRoot;
  });

  afterEach(() => {
    process.env = originalEnv;
    resetBackendConfigForTests();
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it('normalizes x-app-locale header values safely', () => {
    expect(parseAppLanguage(undefined)).toBe('en');
    expect(parseAppLanguage('am')).toBe('am');
    expect(parseAppLanguage('AM-ET')).toBe('am');
    expect(parseAppLanguage(['ti'])).toBe('ti');
    expect(parseAppLanguage('fr')).toBe('en');
  });

  it('builds localized PDF HTML, Excel workbook, and Word lease/overdue documents', async () => {
    const pdfService = new PdfTemplateService();
    const excelService = new ExcelDocumentService();
    const wordService = new WordDocumentService();

    const overview: ReportsOverview = {
      month: '2026-12',
      fromMonth: '2026-12',
      toMonth: '2026-12',
      generatedAt: '2026-12-01T10:00:00.000Z',
      appliedFilters: { fromMonth: '2026-12', toMonth: '2026-12' },
      summary: {
        totalBaseRentCents: 1300000,
        totalVatCents: 195000,
        totalWithholdingCents: 0,
        totalUtilitiesCents: 5000,
        totalBilledCents: 1500000,
        totalCollectedCents: 1200000,
        totalOutstandingCents: 300000,
        totalExpensesCents: 0,
        netOperatingCents: 1200000,
        collectionRatePercent: 80,
        utilityEntryCount: 0,
        invoiceCount: 1,
        expenseEntryCount: 0,
        overdueLeaseCount: 0,
      },
      monthlyTrend: [
        {
          periodMonth: '2026-12',
          baseRentCents: 1300000,
          vatCents: 195000,
          withholdingCents: 0,
          utilitiesTotalCents: 5000,
          billedCents: 1500000,
          collectedCents: 1200000,
          outstandingCents: 300000,
          expensesCents: 0,
          netOperatingCents: 1200000,
          invoiceCount: 1,
          expenseCount: 0,
        },
      ],
      filterOptions: {
        buildings: [{ id: 'b1', code: 'BLD-A', name: 'Sunrise Tower' }],
        floors: [2],
        rooms: [],
        tenants: [],
        leases: [],
        utilityNames: [],
      },
      collectionSummary: [
        {
          buildingId: 'b1',
          buildingCode: 'BLD-A',
          buildingName: 'Sunrise Tower',
          roomCount: 1,
          baseRentCents: 1300000,
          vatCents: 195000,
          withholdingCents: 0,
          utilitiesTotalCents: 5000,
          billedCents: 1500000,
          collectedCents: 1200000,
          outstandingCents: 300000,
          expensesCents: 0,
          netOperatingCents: 1200000,
          collectionRatePercent: 80,
        },
      ],
      utilityUsage: [],
      utilitySubtotals: [],
      invoiceTaxDetails: [],
      overdueBalances: [],
      occupancy: [],
      unitPerformance: [],
      accountStatement: [],
      expenseSummary: [],
      expenseEntries: [],
      tenantRoster: [],
      leaseRenewals: [],
    };

    const tiPdf = pdfService.buildDomainReportHtml('collection-summary', overview, 'Admin', 'ti');
    expect(tiPdf.defaultFileName).toBe('Rent-Collection_All-Buildings_2026-12_ti.pdf');
    expect(tiPdf.html).toContain('<html lang="ti">');
    expect(tiPdf.html).toContain('Noto Sans Ethiopic');
    expect(tiPdf.html).toContain('ጽማቕ ኣከባብ ክራይ — 2026-12');

    const amExcel = await excelService.generateDomainReportWorkbook(
      'collection-summary',
      overview,
      'am',
    );
    expect(amExcel.fileName).toBe('Rent-Collection_All-Buildings_2026-12_am.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(amExcel.filePath);
    expect(workbook.worksheets[0]?.name).toContain('የኪራይ አሰባሰብ');

    const leaseData: LeaseNoticeData = {
      leaseId: 'lease-1',
      leaseNumber: 'LSE-001',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      monthlyRentCents: 1500000,
      depositCents: 3000000,
      billingDay: 5,
      tenantName: 'Abebe Bikila',
      tenantPhone: '+251911223344',
      tenantEmail: null,
      tenantIdNumber: 'ET-12345',
      buildingName: 'Sunrise Tower',
      buildingAddress: 'Bole Road',
      roomNumber: '204',
      floor: 2,
      roomType: 'Office',
      sizeSqm: 42.5,
      vatEnabled: true,
      withholdingRateBps: 200,
      utilities: [
        {
          name: 'Electricity',
          lineType: 'UTILITY',
          billingMode: 'PER_SQM',
          fixedAmountCents: 0,
          unitLabel: 'm²',
          unitRateCents: 350,
        },
      ],
      totalChargedCents: 1500000,
      totalPaidCents: 500000,
      balanceCents: 1000000,
      overdueCharges: [
        {
          periodMonth: '2026-12',
          dueDate: '2026-12-05',
          amountCents: 1500000,
          paidCents: 500000,
          outstandingCents: 1000000,
        },
      ],
      generatedAt: '2026-12-01T10:00:00.000Z',
      generatedBy: 'Admin',
    };

    const amAgreement = await wordService.generateLeaseAgreement(leaseData, 'am');
    expect(amAgreement.fileName).toBe('Lease-Agreement_Abebe-Bikila_Rm204_LSE-001_am.docx');
    const agreementBytes = fs.readFileSync(amAgreement.filePath);
    const agreementMime = await fileTypeFromBuffer(new Uint8Array(agreementBytes));
    expect(agreementMime?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );

    const tiNotice = await wordService.generateOverdueNotice(leaseData, 'ti');
    expect(tiNotice.fileName).toBe('Overdue-Notice_Abebe-Bikila_Rm204_2026-12-01_ti.docx');
    const noticeBytes = fs.readFileSync(tiNotice.filePath);
    const noticeMime = await fileTypeFromBuffer(new Uint8Array(noticeBytes));
    expect(noticeMime?.mime).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
  });
});
