import { Injectable } from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type { AppLanguage, PdfTemplatePayload, ReportsOverview } from '@rent/shared-types';
import { formatCents } from '@rent/shared-utils';
import type { ReportKind } from '@rent/shared-validation';
import {
  ETHIOPIC_FONT_STACK,
  getBackendTranslations,
  getIntlLocale,
} from '../common/i18n/backend-i18n.js';
import type { SampleReportData } from './report-document.types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildPrintableHtmlDocument(options: {
  locale: AppLanguage;
  title: string;
  subtitle: string;
  meta: Array<[string, string]>;
  headers: string[];
  rows: string[][];
  numericColumns?: number[];
  footerNote?: string;
}): string {
  const dict = getBackendTranslations(options.locale);
  const numCols = new Set(options.numericColumns ?? []);
  const metaHtml = options.meta
    .map(
      ([k, v]) => `<div><span class="meta-label">${escapeHtml(k)}:</span> ${escapeHtml(v)}</div>`,
    )
    .join('\n');
  const thHtml = options.headers
    .map((h, i) => `<th${numCols.has(i) ? ' class="num"' : ''}>${escapeHtml(h)}</th>`)
    .join('');
  const bodyHtml =
    options.rows.length > 0
      ? options.rows
          .map(
            (r) =>
              `<tr>${r
                .map(
                  (cell, i) =>
                    `<td${numCols.has(i) ? ' class="num"' : ''}>${escapeHtml(cell)}</td>`,
                )
                .join('')}</tr>`,
          )
          .join('\n')
      : `<tr><td colspan="${options.headers.length}">${escapeHtml(dict.noRecordsFilter)}</td></tr>`;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(options.locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: ${ETHIOPIC_FONT_STACK}; color: ${BRAND_THEME_COLORS.textHex}; margin: 0; font-size: 11px; line-height: 1.45; }
    .header { border-bottom: 2px solid ${BRAND_THEME_COLORS.primaryHex}; padding-bottom: 8px; margin-bottom: 14px; }
    .header h1 { margin: 0 0 2px 0; font-size: 18px; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px 14px; margin-bottom: 14px; background: ${BRAND_THEME_COLORS.surfaceSubtleHex}; border: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; border-radius: 6px; padding: 8px 12px; }
    .meta-label { font-weight: 600; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid ${BRAND_THEME_COLORS.borderHex}; padding: 6px 8px; text-align: left; }
    th { background: ${BRAND_THEME_COLORS.primaryHex}; color: ${BRAND_THEME_COLORS.whiteHex}; font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .footer { margin-top: 18px; font-size: 10px; color: ${BRAND_THEME_COLORS.subtleTextHex}; text-align: right; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(options.title)}</h1>
    <div>${escapeHtml(options.subtitle)}</div>
  </div>
  <div class="meta">${metaHtml}</div>
  <table>
    <thead><tr>${thHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
  <div class="footer">${escapeHtml(options.footerNote ?? dict.printedOfflineFooter)}</div>
</body>
</html>`;
}

/**
 * Generates clean, self-contained HTML templates for Electron's printToPDF pipeline.
 */
@Injectable()
export class PdfTemplateService {
  /**
   * Builds standalone printable HTML with zero application navigation chrome.
   */
  buildSampleReportHtml(data: SampleReportData, locale: AppLanguage = 'en'): PdfTemplatePayload {
    const dict = getBackendTranslations(locale);
    const html = buildPrintableHtmlDocument({
      locale,
      title: dict.samplePdfTitle,
      subtitle: dict.samplePdfSubtitle,
      meta: [
        [dict.generatedAtLabel, data.generatedAt],
        [dict.generatedByLabel, data.generatedBy],
        [dict.registeredUsersLabel, String(data.userCount)],
        [dict.auditLogEntriesLabel, String(data.auditLogCount)],
      ],
      headers: [...dict.sample.headers],
      rows: data.items.map((item) => [
        item.category,
        item.description,
        String(item.units),
        item.amount.toFixed(2),
      ]),
      numericColumns: [2, 3],
      footerNote: dict.samplePdfFooter,
    });

    const timestamp = data.generatedAt.replaceAll(/[:.]/g, '-');
    return {
      html,
      defaultFileName: `sample-statement-${timestamp}.pdf`,
    };
  }

  buildDomainReportHtml(
    kind: ReportKind,
    overview: ReportsOverview,
    generatedBy: string,
    locale: AppLanguage = 'en',
  ): PdfTemplatePayload {
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const stamp = overview.generatedAt.slice(0, 10);

    switch (kind) {
      case 'collection-summary':
        return {
          defaultFileName: `rent-collection-${overview.month}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            title: dict.reports.collectionTitle(overview.month),
            subtitle: dict.reports.collectionSubtitle,
            meta: [
              [dict.billingMonthLabel, overview.month],
              [dict.generatedByLabel, generatedBy],
            ],
            headers: [...dict.reports.collectionHeaders],
            rows: overview.collectionSummary.map((r) => [
              r.buildingCode,
              r.buildingName,
              formatCents(r.billedCents, 'ETB', intlLocale),
              formatCents(r.collectedCents, 'ETB', intlLocale),
              formatCents(r.outstandingCents, 'ETB', intlLocale),
              `${r.collectionRatePercent}%`,
            ]),
            numericColumns: [2, 3, 4, 5],
          }),
        };
      case 'overdue-balances':
        return {
          defaultFileName: `overdue-balances-${overview.month}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            title: dict.reports.overdueTitle,
            subtitle: dict.reports.overdueSubtitle(overview.month),
            meta: [
              [dict.asOfLabel, stamp],
              [dict.generatedByLabel, generatedBy],
            ],
            headers: [...dict.reports.overdueExcelHeaders],
            rows: overview.overdueBalances.map((r) => [
              r.leaseNumber,
              r.buildingName,
              r.roomNumber,
              r.tenantName,
              r.tenantPhone,
              String(r.overdueChargeCount),
              r.earliestDueDate.slice(0, 10),
              formatCents(r.overdueAmountCents, 'ETB', intlLocale),
            ]),
            numericColumns: [5, 7],
          }),
        };
      case 'building-occupancy':
        return {
          defaultFileName: `building-occupancy-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            title: dict.reports.occupancyTitle,
            subtitle: dict.reports.occupancySubtitle,
            meta: [
              [dict.asOfLabel, stamp],
              [dict.generatedByLabel, generatedBy],
            ],
            headers: [...dict.reports.occupancyExcelHeaders],
            rows: overview.occupancy.map((r) => [
              r.buildingCode,
              r.buildingName,
              String(r.totalRooms),
              String(r.occupiedRooms),
              String(r.vacantRooms),
              String(r.maintenanceRooms),
              `${r.occupancyRatePercent}%`,
              formatCents(r.monthlyPotentialCents, 'ETB', intlLocale),
              formatCents(r.activeContractRentCents, 'ETB', intlLocale),
            ]),
            numericColumns: [2, 3, 4, 5, 6, 7, 8],
          }),
        };
      case 'expense-statement':
        return {
          defaultFileName: `expense-statement-${overview.month}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            title: dict.reports.expenseTitle(overview.month),
            subtitle: dict.reports.expenseSubtitle,
            meta: [
              [dict.monthLabel, overview.month],
              [dict.generatedByLabel, generatedBy],
            ],
            headers: [...dict.reports.expenseHeaders],
            rows: overview.expenseSummary.map((r) => [
              r.category,
              String(r.expenseCount),
              formatCents(r.totalAmountCents, 'ETB', intlLocale),
            ]),
            numericColumns: [1, 2],
          }),
        };
      case 'tenant-roster':
        return {
          defaultFileName: `tenant-roster-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            title: dict.reports.rosterTitle,
            subtitle: dict.reports.rosterSubtitle,
            meta: [
              [dict.asOfLabel, stamp],
              [dict.generatedByLabel, generatedBy],
            ],
            headers: [...dict.reports.rosterExcelHeaders],
            rows: overview.tenantRoster.map((r) => [
              r.fullName,
              r.phone,
              r.buildingName,
              r.roomNumber,
              r.leaseNumber,
              formatCents(r.monthlyRentCents, 'ETB', intlLocale),
              formatCents(r.balanceCents, 'ETB', intlLocale),
              r.leaseEndDate.slice(0, 10),
            ]),
            numericColumns: [5, 6],
          }),
        };
    }
  }
}
