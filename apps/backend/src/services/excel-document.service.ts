import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type {
  ExcelInspectionResult,
  GeneratedDocumentResult,
  ReportsOverview,
} from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import type { ReportKind } from '@rent/shared-validation';
import ExcelJS from 'exceljs';
import { fileTypeFromBuffer } from 'file-type';
import { resolveExportsDir, type SampleReportData } from './report-document.types.js';

const XLSX_FALLBACK_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

interface DomainSheetSpec {
  title: string;
  filePrefix: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  currencyCols: number[];
}

function buildDomainSheetSpec(kind: ReportKind, overview: ReportsOverview): DomainSheetSpec {
  switch (kind) {
    case 'collection-summary':
      return {
        title: `Rent Collection (${overview.month})`,
        filePrefix: `rent-collection-${overview.month}`,
        headers: ['Code', 'Building', 'Billed', 'Collected', 'Outstanding', 'Collection %'],
        rows: overview.collectionSummary.map((r) => [
          r.buildingCode,
          r.buildingName,
          fromCents(r.billedCents),
          fromCents(r.collectedCents),
          fromCents(r.outstandingCents),
          r.collectionRatePercent,
        ]),
        currencyCols: [3, 4, 5],
      };
    case 'overdue-balances':
      return {
        title: 'Overdue Balances',
        filePrefix: `overdue-balances-${overview.month}`,
        headers: [
          'Lease #',
          'Building',
          'Room',
          'Tenant',
          'Phone',
          'Periods',
          'Earliest Due',
          'Overdue',
        ],
        rows: overview.overdueBalances.map((r) => [
          r.leaseNumber,
          r.buildingName,
          r.roomNumber,
          r.tenantName,
          r.tenantPhone,
          r.overdueChargeCount,
          r.earliestDueDate.slice(0, 10),
          fromCents(r.overdueAmountCents),
        ]),
        currencyCols: [8],
      };
    case 'building-occupancy':
      return {
        title: 'Building Occupancy',
        filePrefix: `building-occupancy-${overview.month}`,
        headers: [
          'Code',
          'Building',
          'Total',
          'Occupied',
          'Vacant',
          'Maint.',
          'Occupancy %',
          'Potential Rent',
          'Active Rent',
        ],
        rows: overview.occupancy.map((r) => [
          r.buildingCode,
          r.buildingName,
          r.totalRooms,
          r.occupiedRooms,
          r.vacantRooms,
          r.maintenanceRooms,
          r.occupancyRatePercent,
          fromCents(r.monthlyPotentialCents),
          fromCents(r.activeContractRentCents),
        ]),
        currencyCols: [8, 9],
      };
    case 'expense-statement':
      return {
        title: `Expenses (${overview.month})`,
        filePrefix: `expense-statement-${overview.month}`,
        headers: ['Category', 'Entries', 'Total Amount'],
        rows: overview.expenseSummary.map((r) => [
          r.category,
          r.expenseCount,
          fromCents(r.totalAmountCents),
        ]),
        currencyCols: [3],
      };
    case 'tenant-roster':
      return {
        title: 'Active Tenant Roster',
        filePrefix: `tenant-roster-${overview.month}`,
        headers: [
          'Tenant',
          'Phone',
          'Building',
          'Room',
          'Lease #',
          'Monthly Rent',
          'Balance',
          'End Date',
        ],
        rows: overview.tenantRoster.map((r) => [
          r.fullName,
          r.phone,
          r.buildingName,
          r.roomNumber,
          r.leaseNumber,
          fromCents(r.monthlyRentCents),
          fromCents(r.balanceCents),
          r.leaseEndDate.slice(0, 10),
        ]),
        currencyCols: [6, 7],
      };
  }
}

/**
 * Generates and inspects Excel (.xlsx) workbooks from pre-fetched report data.
 */
@Injectable()
export class ExcelDocumentService {
  private async saveWorkbook(
    workbook: ExcelJS.Workbook,
    fileName: string,
  ): Promise<GeneratedDocumentResult> {
    const exportsDir = resolveExportsDir();
    await mkdir(exportsDir, { recursive: true });

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.from(rawBuffer);
    const detected = await fileTypeFromBuffer(new Uint8Array(buffer));
    const mimeType = detected?.mime ?? XLSX_FALLBACK_MIME;

    const filePath = path.join(exportsDir, fileName);
    await writeFile(filePath, buffer);

    return {
      filePath,
      fileName,
      mimeType,
      sizeBytes: buffer.byteLength,
    };
  }

  /**
   * Renders a formatted .xlsx report into the exports directory.
   */
  async generateSampleWorkbook(data: SampleReportData): Promise<GeneratedDocumentResult> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Rent Management System';
    workbook.created = new Date(data.generatedAt);

    const sheet = workbook.addWorksheet('System Summary');
    sheet.columns = [
      { header: 'Category', key: 'category', width: 22 },
      { header: 'Description', key: 'description', width: 38 },
      { header: 'Units', key: 'units', width: 12 },
      { header: 'Amount (ETB)', key: 'amount', width: 18 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: BRAND_THEME_COLORS.whiteArgb } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: BRAND_THEME_COLORS.primaryArgb },
    };

    for (const item of data.items) {
      sheet.addRow({
        category: item.category,
        description: item.description,
        units: item.units,
        amount: item.amount,
      });
    }

    const lastDataRow = 1 + data.items.length;
    const totalRow = sheet.addRow({
      category: 'TOTAL',
      description: `Generated by ${data.generatedBy}`,
      units: { formula: `SUM(C2:C${lastDataRow})` },
      amount: { formula: `SUM(D2:D${lastDataRow})` },
    });
    totalRow.font = { bold: true };
    sheet.getColumn('amount').numFmt = '#,##0.00';

    const timestamp = data.generatedAt.replaceAll(/[:.]/g, '-');
    return this.saveWorkbook(workbook, `sample-report-${timestamp}.xlsx`);
  }

  async generateDomainReportWorkbook(
    kind: ReportKind,
    overview: ReportsOverview,
  ): Promise<GeneratedDocumentResult> {
    const spec = buildDomainSheetSpec(kind, overview);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Rent Management System';
    workbook.created = new Date(overview.generatedAt);

    const sheet = workbook.addWorksheet(spec.title.slice(0, 31));
    sheet.addRow(spec.headers);

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: BRAND_THEME_COLORS.whiteArgb } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: BRAND_THEME_COLORS.primaryArgb },
    };

    for (const row of spec.rows) {
      sheet.addRow(row);
    }

    if (spec.rows.length > 0 && spec.currencyCols.length > 0) {
      const lastRow = 1 + spec.rows.length;
      const totalCells: Array<string | { formula: string }> = spec.headers.map((_, idx) => {
        const colNum = idx + 1;
        if (idx === 0) return 'TOTAL';
        if (spec.currencyCols.includes(colNum)) {
          const letter = sheet.getColumn(colNum).letter;
          return { formula: `SUM(${letter}2:${letter}${lastRow})` };
        }
        return '';
      });
      const totalRow = sheet.addRow(totalCells);
      totalRow.font = { bold: true };
    }

    for (const colNum of spec.currencyCols) {
      sheet.getColumn(colNum).numFmt = '#,##0.00';
    }
    sheet.columns.forEach((col) => {
      col.width = Math.max(col.width ?? 14, 16);
    });

    const timestamp = overview.generatedAt.replaceAll(/[:.]/g, '-');
    return this.saveWorkbook(workbook, `${spec.filePrefix}-${timestamp}.xlsx`);
  }

  /**
   * Reads an existing .xlsx workbook to verify its file signature, sheets, and row count.
   */
  async inspectWorkbook(filePath: string): Promise<ExcelInspectionResult> {
    const resolvedPath = path.resolve(filePath);
    const exportsDir = path.resolve(resolveExportsDir());
    if (!resolvedPath.startsWith(`${exportsDir}${path.sep}`)) {
      throw new Error('Requested Excel file is outside the exports directory');
    }

    const bytes = await readFile(resolvedPath);
    const detected = await fileTypeFromBuffer(new Uint8Array(bytes));
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );

    const firstSheet = workbook.worksheets[0];
    return {
      fileName: path.basename(resolvedPath),
      mimeType: detected?.mime ?? XLSX_FALLBACK_MIME,
      sheetNames: workbook.worksheets.map((ws) => ws.name),
      rowCount: firstSheet ? firstSheet.rowCount : 0,
    };
  }
}
