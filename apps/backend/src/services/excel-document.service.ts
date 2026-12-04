import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type {
  AppLanguage,
  ExcelInspectionResult,
  GeneratedDocumentResult,
  ReportsOverview,
} from '@rent/shared-types';
import { formatDualCalendarDate, formatFloorShortCode, fromCents } from '@rent/shared-utils';
import type { ReportKind } from '@rent/shared-validation';
import ExcelJS from 'exceljs';
import { fileTypeFromBuffer } from 'file-type';
import { getBackendTranslations } from '../common/i18n/backend-i18n.js';
import { resolveExportsDir, type SampleReportData } from './report-document.types.js';
import { buildScopeMetaPairs, formatPeriodLabel } from './report-scope-formatter.js';

const XLSX_FALLBACK_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ZEBRA_FILL_ARGB = 'FFF8FAFC';
const TOTAL_FILL_ARGB = 'FFF1F5F9';
const BORDER_ARGB = 'FFE2E8F0';
const BORDER_DARK_ARGB = 'FFCBD5E1';

interface WorksheetTableSpec {
  sheetName: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number | null>>;
  currencyCols?: number[];
  decimalSumCols?: number[];
  integerSumCols?: number[];
  decimalFormatCols?: number[];
}

interface DomainWorkbookSpec {
  filePrefix: string;
  sheets: WorksheetTableSpec[];
}

function sanitizeSheetName(raw: string): string {
  const cleaned = raw.replace(/[*?:\\/[\]]/g, '').trim();
  return (cleaned || 'Report').slice(0, 31);
}

function buildDomainWorkbookSpec(
  kind: ReportKind,
  overview: ReportsOverview,
  locale: AppLanguage,
): DomainWorkbookSpec {
  const dict = getBackendTranslations(locale);
  const periodLabel = formatPeriodLabel(overview);
  const translateStatus = (key: string | null | undefined): string =>
    key ? (dict.statusMap[key] ?? key) : '—';
  const formatDualCell = (iso: string): string => {
    const dual = formatDualCalendarDate(iso, locale);
    return dual.ec ? `${dual.gc} (${dual.ec} EC)` : iso.slice(0, 10);
  };

  switch (kind) {
    case 'collection-summary':
      return {
        filePrefix: `rent-collection-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.collectionTitle(periodLabel),
            title: dict.reports.collectionTitle(periodLabel),
            subtitle: dict.reports.collectionSubtitle,
            headers: [...dict.reports.collectionHeaders],
            rows: overview.collectionSummary.map((r) => [
              r.buildingCode,
              r.buildingName,
              r.roomCount,
              fromCents(r.baseRentCents),
              fromCents(r.vatCents),
              fromCents(r.withholdingCents),
              fromCents(r.utilitiesTotalCents),
              fromCents(r.lateFeeCents),
              fromCents(r.billedCents),
              fromCents(r.collectedCents),
              fromCents(r.outstandingCents),
              fromCents(r.expensesCents),
              fromCents(r.netOperatingCents),
              r.collectionRatePercent ?? '—',
            ]),
            integerSumCols: [3],
            currencyCols: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
          },
        ],
      };

    case 'utility-usage':
      return {
        filePrefix: `utility-usage-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.utilityTitle(periodLabel),
            title: dict.reports.utilityTitle(periodLabel),
            subtitle: dict.reports.utilitySubtitle,
            headers: [...dict.reports.utilityHeaders],
            rows: overview.utilityUsage.map((r) => [
              r.periodMonth,
              r.buildingName,
              formatFloorShortCode(r.floor),
              r.roomNumber,
              r.tenantName,
              r.leaseNumber,
              r.utilityName,
              translateStatus(r.lineType),
              translateStatus(r.billingMode),
              r.previousReading,
              r.currentReading,
              r.quantity,
              r.unitRateCents !== null ? fromCents(r.unitRateCents) : null,
              fromCents(r.amountCents),
            ]),
            decimalFormatCols: [10, 11, 12],
            decimalSumCols: [12],
            currencyCols: [13, 14],
          },
          {
            sheetName: dict.reports.utilitySummaryTitle,
            title: dict.reports.utilitySummaryTitle,
            subtitle: dict.reports.utilitySubtitle,
            headers: [...dict.reports.utilitySummaryHeaders],
            rows: overview.utilitySubtotals.map((s) => [
              s.utilityName,
              translateStatus(s.lineType),
              translateStatus(s.billingMode),
              s.unitLabel ?? '—',
              s.entryCount,
              s.totalQuantity,
              fromCents(s.totalAmountCents),
            ]),
            integerSumCols: [5],
            decimalFormatCols: [6],
            decimalSumCols: [6],
            currencyCols: [7],
          },
        ],
      };

    case 'invoice-tax-detail':
      return {
        filePrefix: `invoices-taxes-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.invoiceTaxTitle(periodLabel),
            title: dict.reports.invoiceTaxTitle(periodLabel),
            subtitle: dict.reports.invoiceTaxSubtitle,
            headers: [...dict.reports.invoiceTaxHeaders],
            rows: overview.invoiceTaxDetails.map((r) => [
              r.periodMonth,
              r.dueDate.slice(0, 10),
              r.buildingName,
              formatFloorShortCode(r.floor),
              r.roomNumber,
              r.tenantName,
              r.leaseNumber,
              fromCents(r.baseRentCents),
              fromCents(r.vatCents),
              fromCents(r.withholdingCents),
              fromCents(r.utilitiesTotalCents),
              fromCents(r.lateFeeCents),
              fromCents(r.amountCents),
              fromCents(r.paidCents),
              fromCents(r.outstandingCents),
              translateStatus(r.status),
            ]),
            currencyCols: [8, 9, 10, 11, 12, 13, 14, 15],
          },
        ],
      };

    case 'overdue-balances':
      return {
        filePrefix: `overdue-balances-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.overdueTitle,
            title: dict.reports.overdueTitle,
            subtitle: dict.reports.overdueSubtitle(periodLabel),
            headers: [...dict.reports.overdueExcelHeaders],
            rows: overview.overdueBalances.map((r) => [
              r.leaseNumber,
              r.buildingName,
              formatFloorShortCode(r.floor),
              r.roomNumber,
              r.tenantName,
              r.tenantPhone,
              r.overdueChargeCount,
              r.earliestDueDate.slice(0, 10),
              r.daysOverdue,
              r.agingBucket,
              fromCents(r.overdueAmountCents),
              `${r.buildingName} #${r.roomNumber}`,
            ]),
            integerSumCols: [7],
            currencyCols: [11],
          },
        ],
      };

    case 'building-occupancy':
      return {
        filePrefix: `building-occupancy-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.occupancyTitle,
            title: dict.reports.occupancyTitle,
            subtitle: dict.reports.occupancySubtitle,
            headers: [...dict.reports.occupancyExcelHeaders],
            rows: overview.occupancy.map((r) => [
              r.buildingCode,
              r.buildingName,
              r.totalRooms,
              r.occupiedRooms,
              r.vacantRooms,
              r.maintenanceRooms,
              r.occupancyRatePercent,
              r.totalSizeSqm,
              r.occupiedSizeSqm,
              fromCents(r.monthlyPotentialCents),
              fromCents(r.activeContractRentCents),
            ]),
            integerSumCols: [3, 4, 5, 6],
            decimalFormatCols: [8, 9],
            decimalSumCols: [8, 9],
            currencyCols: [10, 11],
          },
          {
            sheetName: dict.reports.unitPerformanceTitle,
            title: dict.reports.unitPerformanceTitle,
            subtitle: dict.reports.occupancySubtitle,
            headers: [...dict.reports.unitPerformanceHeaders],
            rows: overview.unitPerformance.map((r) => [
              r.buildingCode,
              r.buildingName,
              formatFloorShortCode(r.floor),
              r.roomNumber,
              dict.roomTypeMap[r.roomType] ?? r.roomType,
              r.sizeSqm,
              fromCents(r.monthlyRateCents),
              r.ratePerSqmCents !== null ? fromCents(r.ratePerSqmCents) : null,
              translateStatus(r.status),
              r.activeTenantName ?? '—',
              r.leaseCount,
              fromCents(r.billedCents),
              fromCents(r.utilitiesBilledCents),
              fromCents(r.collectedCents),
              fromCents(r.outstandingCents),
            ]),
            decimalFormatCols: [6],
            decimalSumCols: [6],
            integerSumCols: [11],
            currencyCols: [7, 8, 12, 13, 14, 15],
          },
        ],
      };

    case 'account-statement':
      return {
        filePrefix: `account-statement-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.statementTitle(periodLabel),
            title: dict.reports.statementTitle(periodLabel),
            subtitle: dict.reports.statementSubtitle,
            headers: [...dict.reports.statementHeaders],
            rows: overview.accountStatement.map((r) => [
              r.entryDate.slice(0, 10),
              r.periodOrRef,
              translateStatus(r.entryCategory),
              r.buildingName,
              formatFloorShortCode(r.floor),
              r.roomNumber,
              r.leaseNumber,
              r.tenantName,
              translateStatus(r.methodOrStatus),
              r.description,
              r.debitCents > 0 ? fromCents(r.debitCents) : 0,
              r.creditCents > 0 ? fromCents(r.creditCents) : 0,
              fromCents(r.runningBalanceCents),
            ]),
            currencyCols: [11, 12, 13],
            // Exclude running balance col 13 from vertical SUM (sum debits & credits only)
            decimalFormatCols: [],
          },
        ],
      };

    case 'expense-statement':
      return {
        filePrefix: `expense-statement-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.expenseLedgerTitle,
            title: dict.reports.expenseTitle(periodLabel),
            subtitle: dict.reports.expenseSubtitle,
            headers: [...dict.reports.expenseLedgerHeaders],
            rows: overview.expenseEntries.map((r) => [
              r.expenseNumber,
              r.expenseDate.slice(0, 10),
              r.buildingName,
              r.category,
              r.title,
              r.vendor ?? '—',
              r.receiptRef ?? '—',
              fromCents(r.amountCents),
            ]),
            currencyCols: [8],
          },
          {
            sheetName: dict.reports.expenseTitle(periodLabel),
            title: dict.reports.expenseTitle(periodLabel),
            subtitle: dict.reports.expenseSubtitle,
            headers: [...dict.reports.expenseHeaders],
            rows: overview.expenseSummary.map((r) => [
              r.category,
              r.expenseCount,
              fromCents(r.totalAmountCents),
            ]),
            integerSumCols: [2],
            currencyCols: [3],
          },
        ],
      };

    case 'tenant-roster':
      return {
        filePrefix: `tenant-roster-${periodLabel.replaceAll(/\s+/g, '')}`,
        sheets: [
          {
            sheetName: dict.reports.rosterTitle,
            title: dict.reports.rosterTitle,
            subtitle: dict.reports.rosterSubtitle,
            headers: [...dict.reports.rosterExcelHeaders],
            rows: overview.tenantRoster.map((r) => [
              r.fullName,
              r.phone,
              r.email ?? '—',
              r.buildingName,
              formatFloorShortCode(r.floor),
              r.roomNumber,
              dict.roomTypeMap[r.roomType] ?? r.roomType,
              r.sizeSqm,
              r.leaseNumber,
              translateStatus(r.leaseStatus),
              formatDualCell(r.startDate),
              formatDualCell(r.leaseEndDate),
              r.renewalCount,
              fromCents(r.initialMonthlyRentCents),
              fromCents(r.monthlyRentCents),
              r.vatEnabled ? '15%' : '—',
              r.withholdingRateBps > 0 ? Number((r.withholdingRateBps / 100).toFixed(2)) : 0,
              r.utilityCount,
              fromCents(r.totalBilledCents),
              fromCents(r.totalPaidCents),
              fromCents(r.balanceCents),
            ]),
            decimalFormatCols: [8, 17],
            decimalSumCols: [8],
            integerSumCols: [13, 18],
            currencyCols: [14, 15, 19, 20, 21],
          },
          {
            sheetName: dict.reports.renewalHistoryTitle,
            title: dict.reports.renewalHistoryTitle,
            subtitle: dict.reports.rosterSubtitle,
            headers: [...dict.reports.renewalHistoryHeaders],
            rows: overview.leaseRenewals.map((r) => [
              r.leaseNumber,
              r.buildingName,
              `${formatFloorShortCode(r.floor)} #${r.roomNumber}`,
              r.tenantName,
              formatDualCell(r.renewedAt),
              formatDualCell(r.previousEndDate),
              formatDualCell(r.newEndDate),
              fromCents(r.previousMonthlyRentCents),
              fromCents(r.newMonthlyRentCents),
              fromCents(r.rentChangeCents),
              [r.notes, r.performedByName].filter(Boolean).join(' • ') || '—',
            ]),
            currencyCols: [8, 9, 10],
          },
        ],
      };
  }
}

function resolveFormulaColsForSheet(
  kind: ReportKind,
  spec: WorksheetTableSpec,
  sheetIdx: number,
): number[] {
  const cols = new Set<number>([
    ...(spec.integerSumCols ?? []),
    ...(spec.decimalSumCols ?? []),
    ...(spec.currencyCols ?? []),
  ]);

  if (kind === 'utility-usage' && sheetIdx === 0) {
    cols.delete(13); // Do not SUM unit rate column
  }
  if (kind === 'building-occupancy' && sheetIdx === 1) {
    cols.delete(8); // Do not SUM rate per m²
  }
  if (kind === 'account-statement') {
    cols.delete(13); // Do not SUM running balance
  }
  if (kind === 'tenant-roster' && sheetIdx === 1) {
    // Do not SUM stacked historical Previous Rent & New Rent snapshot columns
    cols.delete(8);
    cols.delete(9);
  }

  return Array.from(cols).sort((a, b) => a - b);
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
  async generateSampleWorkbook(
    data: SampleReportData,
    locale: AppLanguage = 'en',
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = dict.appName;
    workbook.created = new Date(data.generatedAt);

    const sheet = workbook.addWorksheet(dict.sample.sheetName.slice(0, 31));
    const [hCategory, hDescription, hUnits, hAmount] = dict.sample.headers;
    sheet.columns = [
      { header: hCategory, key: 'category', width: 22 },
      { header: hDescription, key: 'description', width: 38 },
      { header: hUnits, key: 'units', width: 12 },
      { header: hAmount, key: 'amount', width: 18 },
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
      category: dict.totalLabel,
      description: dict.sample.generatedBySummary(data.generatedBy),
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
    locale: AppLanguage = 'en',
    generatedBy?: string,
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const spec = buildDomainWorkbookSpec(kind, overview, locale);
    const scopePairs = buildScopeMetaPairs(overview, locale);
    if (generatedBy) {
      scopePairs.push([dict.generatedByLabel, generatedBy]);
    }
    const scopeSummary = scopePairs.map(([k, v]) => `${k}: ${v}`).join('   |   ');

    const workbook = new ExcelJS.Workbook();
    workbook.creator = dict.appName;
    workbook.created = new Date(overview.generatedAt);

    const usedSheetNames = new Set<string>();

    spec.sheets.forEach((sheetSpec, sheetIdx) => {
      let sheetTitle = sanitizeSheetName(sheetSpec.sheetName);
      if (usedSheetNames.has(sheetTitle)) {
        sheetTitle = sanitizeSheetName(`${sheetTitle.slice(0, 27)}-${sheetIdx + 1}`);
      }
      usedSheetNames.add(sheetTitle);

      const sheet = workbook.addWorksheet(sheetTitle, {
        views: [{ state: 'frozen', ySplit: 4 }],
      });

      const lastColLetter = sheet.getColumn(sheetSpec.headers.length).letter;

      // Row 1: Title banner
      const titleRow = sheet.addRow([sheetSpec.title]);
      sheet.mergeCells(`A1:${lastColLetter}1`);
      titleRow.height = 24;
      const titleCell = sheet.getCell('A1');
      titleCell.font = {
        bold: true,
        size: 13,
        color: { argb: BRAND_THEME_COLORS.primaryArgb },
      };
      titleCell.alignment = { vertical: 'middle' };

      // Row 2: Subtitle & Active Scope
      const metaRow = sheet.addRow([`${sheetSpec.subtitle}  •  ${scopeSummary}`]);
      sheet.mergeCells(`A2:${lastColLetter}2`);
      metaRow.height = 19;
      const metaCell = sheet.getCell('A2');
      metaCell.font = { size: 9.5, color: { argb: 'FF475569' } };
      metaCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: ZEBRA_FILL_ARGB },
      };
      metaCell.alignment = { vertical: 'middle', wrapText: true };

      // Row 3: Spacer
      const spacerRow = sheet.addRow([]);
      spacerRow.height = 8;

      // Row 4: Table Headers
      const headerRowIdx = 4;
      const headerRow = sheet.addRow(sheetSpec.headers);
      headerRow.height = 24;
      headerRow.font = { bold: true, size: 10, color: { argb: BRAND_THEME_COLORS.whiteArgb } };
      headerRow.alignment = { vertical: 'middle', wrapText: true };
      headerRow.eachCell((cell, colNumber) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: BRAND_THEME_COLORS.primaryArgb },
        };
        if (
          sheetSpec.currencyCols?.includes(colNumber) ||
          sheetSpec.integerSumCols?.includes(colNumber) ||
          sheetSpec.decimalFormatCols?.includes(colNumber)
        ) {
          cell.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
        }
      });

      sheet.autoFilter = `A${headerRowIdx}:${lastColLetter}${headerRowIdx}`;

      // Data Rows
      const dataStartRow = headerRowIdx + 1;
      sheetSpec.rows.forEach((rawRow, idx) => {
        const normalized = rawRow.map((val) => (val === null ? '—' : val));
        const excelRow = sheet.addRow(normalized);
        excelRow.height = 19;
        const isEven = idx % 2 === 1;
        excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.border = {
            top: { style: 'thin', color: { argb: BORDER_ARGB } },
            bottom: { style: 'thin', color: { argb: BORDER_ARGB } },
            left: { style: 'thin', color: { argb: BORDER_ARGB } },
            right: { style: 'thin', color: { argb: BORDER_ARGB } },
          };
          if (isEven) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: ZEBRA_FILL_ARGB },
            };
          }
          if (
            sheetSpec.currencyCols?.includes(colNumber) ||
            sheetSpec.integerSumCols?.includes(colNumber) ||
            sheetSpec.decimalFormatCols?.includes(colNumber)
          ) {
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          } else {
            cell.alignment = { vertical: 'middle' };
          }
        });
      });

      // Totals Row with Excel SUM formulas
      const formulaCols = resolveFormulaColsForSheet(kind, sheetSpec, sheetIdx);
      if (sheetSpec.rows.length > 0 && formulaCols.length > 0) {
        const lastDataRow = headerRowIdx + sheetSpec.rows.length;
        const totalCells: Array<string | { formula: string }> = sheetSpec.headers.map((_, idx) => {
          const colNum = idx + 1;
          if (idx === 0) return dict.totalLabel;
          if (formulaCols.includes(colNum)) {
            const letter = sheet.getColumn(colNum).letter;
            return { formula: `SUM(${letter}${dataStartRow}:${letter}${lastDataRow})` };
          }
          return '';
        });

        const totalRow = sheet.addRow(totalCells);
        totalRow.height = 22;
        totalRow.font = { bold: true, size: 10 };
        totalRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: TOTAL_FILL_ARGB },
          };
          cell.border = {
            top: { style: 'thin', color: { argb: BORDER_DARK_ARGB } },
            bottom: { style: 'double', color: { argb: BORDER_DARK_ARGB } },
          };
          if (formulaCols.includes(colNumber)) {
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          }
        });
      }

      // Apply Number Formats
      for (const colNum of sheetSpec.currencyCols ?? []) {
        sheet.getColumn(colNum).numFmt = '#,##0.00';
      }
      for (const colNum of sheetSpec.decimalFormatCols ?? []) {
        sheet.getColumn(colNum).numFmt = '#,##0.##';
      }
      for (const colNum of sheetSpec.integerSumCols ?? []) {
        sheet.getColumn(colNum).numFmt = '#,##0';
      }

      // Compute balanced column widths from headers + cell data
      sheetSpec.headers.forEach((headerText, colIdx) => {
        const colNum = colIdx + 1;
        let maxLen = headerText.length + 3;
        for (const r of sheetSpec.rows) {
          const val = r[colIdx];
          const strLen = val === null || val === undefined ? 1 : String(val).length;
          if (strLen > maxLen) {
            maxLen = strLen;
          }
        }
        const minW = sheetSpec.currencyCols?.includes(colNum) ? 15 : 11;
        sheet.getColumn(colNum).width = Math.min(42, Math.max(minW, maxLen + 3));
      });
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
