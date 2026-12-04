import { Injectable } from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type { AppLanguage, PdfTemplatePayload, ReportsOverview } from '@rent/shared-types';
import { formatCents, formatDualCalendarDate, formatFloorShortCode } from '@rent/shared-utils';
import type { ReportKind } from '@rent/shared-validation';
import {
  ETHIOPIC_FONT_STACK,
  getBackendTranslations,
  getIntlLocale,
} from '../common/i18n/backend-i18n.js';
import type { SampleReportData } from './report-document.types.js';
import { buildScopeMetaPairs, formatPeriodLabel } from './report-scope-formatter.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface PdfKpiCard {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'warning';
}

interface PdfTableSection {
  heading?: string;
  headers: string[];
  rows: string[][];
  totalsRow?: string[];
  numericColumns?: number[];
}

function buildPrintableHtmlDocument(options: {
  locale: AppLanguage;
  orientation?: 'portrait' | 'landscape';
  title: string;
  subtitle: string;
  meta: Array<[string, string]>;
  kpis?: PdfKpiCard[];
  sections: PdfTableSection[];
  footerNote?: string;
}): string {
  const dict = getBackendTranslations(options.locale);
  const pageSize = options.orientation === 'landscape' ? 'A4 landscape' : 'A4';
  const pageMargin = options.orientation === 'landscape' ? '12mm 11mm' : '15mm 14mm';

  const metaHtml = options.meta
    .map(
      ([k, v]) => `<div><span class="meta-label">${escapeHtml(k)}:</span> ${escapeHtml(v)}</div>`,
    )
    .join('\n');

  const kpisHtml =
    options.kpis && options.kpis.length > 0
      ? `<div class="kpi-strip">${options.kpis
          .map(
            (k) => `<div class="kpi-card tone-${k.tone ?? 'neutral'}">
              <div class="kpi-label">${escapeHtml(k.label)}</div>
              <div class="kpi-value">${escapeHtml(k.value)}</div>
            </div>`,
          )
          .join('')}</div>`
      : '';

  const sectionsHtml = options.sections
    .map((section) => {
      const numCols = new Set(section.numericColumns ?? []);
      const thHtml = section.headers
        .map((h, i) => `<th${numCols.has(i) ? ' class="num"' : ''}>${escapeHtml(h)}</th>`)
        .join('');
      const bodyHtml =
        section.rows.length > 0
          ? section.rows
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
          : `<tr><td colspan="${section.headers.length}" class="empty">${escapeHtml(dict.noRecordsFilter)}</td></tr>`;

      const footHtml =
        section.totalsRow && section.rows.length > 0
          ? `<tfoot><tr>${section.totalsRow
              .map(
                (cell, i) => `<td${numCols.has(i) ? ' class="num"' : ''}>${escapeHtml(cell)}</td>`,
              )
              .join('')}</tr></tfoot>`
          : '';

      const headingHtml = section.heading
        ? `<h2 class="section-heading">${escapeHtml(section.heading)}</h2>`
        : '';

      return `${headingHtml}<table><thead><tr>${thHtml}</tr></thead><tbody>${bodyHtml}</tbody>${footHtml}</table>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(options.locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    @page { size: ${pageSize}; margin: ${pageMargin}; }
    * { box-sizing: border-box; }
    body { font-family: ${ETHIOPIC_FONT_STACK}; color: ${BRAND_THEME_COLORS.textHex}; margin: 0; font-size: 10px; line-height: 1.4; }
    .header { border-bottom: 2px solid ${BRAND_THEME_COLORS.primaryHex}; padding-bottom: 7px; margin-bottom: 10px; }
    .header h1 { margin: 0 0 2px 0; font-size: 16px; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .header .subtitle { color: ${BRAND_THEME_COLORS.mutedTextHex}; font-size: 10.5px; }
    .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px 12px; margin-bottom: 10px; background: ${BRAND_THEME_COLORS.surfaceSubtleHex}; border: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; border-radius: 5px; padding: 7px 10px; }
    .meta-label { font-weight: 600; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .kpi-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
    .kpi-card { border: 1px solid ${BRAND_THEME_COLORS.borderHex}; border-radius: 5px; padding: 6px 9px; background: ${BRAND_THEME_COLORS.whiteHex}; }
    .kpi-card.tone-positive { border-left: 3px solid ${BRAND_THEME_COLORS.secondaryHex}; }
    .kpi-card.tone-warning { border-left: 3px solid #D97706; }
    .kpi-card.tone-neutral { border-left: 3px solid ${BRAND_THEME_COLORS.primaryHex}; }
    .kpi-label { font-size: 9px; color: ${BRAND_THEME_COLORS.mutedTextHex}; text-transform: uppercase; letter-spacing: 0.03em; }
    .kpi-value { font-size: 13px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .section-heading { font-size: 12px; color: ${BRAND_THEME_COLORS.primaryHex}; margin: 14px 0 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; margin-bottom: 12px; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td { border: 1px solid ${BRAND_THEME_COLORS.borderHex}; padding: 4.5px 6px; text-align: left; vertical-align: top; }
    th { background: ${BRAND_THEME_COLORS.primaryHex}; color: ${BRAND_THEME_COLORS.whiteHex}; font-weight: 600; font-size: 9.5px; }
    tbody tr:nth-child(even) { background: ${BRAND_THEME_COLORS.surfaceSubtleHex}; }
    tfoot td { background: #F1F5F9; font-weight: 700; border-top: 2px solid ${BRAND_THEME_COLORS.primaryHex}; }
    td.empty { text-align: center; color: ${BRAND_THEME_COLORS.mutedTextHex}; padding: 12px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .footer { margin-top: 12px; font-size: 9px; color: ${BRAND_THEME_COLORS.subtleTextHex}; text-align: right; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(options.title)}</h1>
    <div class="subtitle">${escapeHtml(options.subtitle)}</div>
  </div>
  <div class="meta">${metaHtml}</div>
  ${kpisHtml}
  ${sectionsHtml}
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
      orientation: 'portrait',
      title: dict.samplePdfTitle,
      subtitle: dict.samplePdfSubtitle,
      meta: [
        [dict.generatedAtLabel, data.generatedAt],
        [dict.generatedByLabel, data.generatedBy],
        [dict.registeredUsersLabel, String(data.userCount)],
        [dict.auditLogEntriesLabel, String(data.auditLogCount)],
      ],
      sections: [
        {
          headers: [...dict.sample.headers],
          rows: data.items.map((item) => [
            item.category,
            item.description,
            String(item.units),
            item.amount.toFixed(2),
          ]),
          numericColumns: [2, 3],
        },
      ],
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
    const periodLabel = formatPeriodLabel(overview);
    const stamp = overview.generatedAt.slice(0, 10);
    const fmt = (cents: number): string => formatCents(cents, 'ETB', intlLocale);
    const fmtNum = (val: number | null): string =>
      val === null ? '—' : val.toLocaleString(intlLocale, { maximumFractionDigits: 2 });
    const translateStatus = (key: string | null | undefined): string =>
      key ? (dict.statusMap[key] ?? key) : '—';

    const meta: Array<[string, string]> = [
      ...buildScopeMetaPairs(overview, locale),
      [dict.generatedByLabel, generatedBy],
      [dict.generatedAtLabel, stamp],
    ];

    const s = overview.summary;

    switch (kind) {
      case 'collection-summary':
        return {
          defaultFileName: `rent-collection-${periodLabel.replaceAll(/\s+/g, '')}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.collectionTitle(periodLabel),
            subtitle: dict.reports.collectionSubtitle,
            meta,
            kpis: [
              { label: dict.reports.kpis.totalBilled, value: fmt(s.totalBilledCents) },
              {
                label: dict.reports.kpis.collected,
                value: fmt(s.totalCollectedCents),
                tone: 'positive',
              },
              {
                label: dict.reports.kpis.outstanding,
                value: fmt(s.totalOutstandingCents),
                tone: s.totalOutstandingCents > 0 ? 'warning' : 'neutral',
              },
              {
                label: dict.reports.kpis.netOperating,
                value: fmt(s.netOperatingCents),
                tone: s.netOperatingCents >= 0 ? 'positive' : 'warning',
              },
            ],
            sections: [
              {
                headers: [...dict.reports.collectionHeaders],
                rows: overview.collectionSummary.map((r) => [
                  r.buildingCode,
                  r.buildingName,
                  String(r.roomCount),
                  fmt(r.baseRentCents),
                  fmt(r.vatCents),
                  fmt(r.withholdingCents),
                  fmt(r.utilitiesTotalCents),
                  fmt(r.lateFeeCents),
                  fmt(r.billedCents),
                  fmt(r.collectedCents),
                  fmt(r.outstandingCents),
                  fmt(r.expensesCents),
                  fmt(r.netOperatingCents),
                  r.collectionRatePercent !== null ? `${r.collectionRatePercent}%` : '—',
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  String(overview.collectionSummary.reduce((acc, r) => acc + r.roomCount, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.baseRentCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.vatCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.withholdingCents, 0)),
                  fmt(
                    overview.collectionSummary.reduce((acc, r) => acc + r.utilitiesTotalCents, 0),
                  ),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.lateFeeCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.billedCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.collectedCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.outstandingCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.expensesCents, 0)),
                  fmt(overview.collectionSummary.reduce((acc, r) => acc + r.netOperatingCents, 0)),
                  s.collectionRatePercent !== null ? `${s.collectionRatePercent}%` : '—',
                ],
                numericColumns: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
              },
            ],
          }),
        };

      case 'utility-usage':
        return {
          defaultFileName: `utility-usage-${periodLabel.replaceAll(/\s+/g, '')}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.utilityTitle(periodLabel),
            subtitle: dict.reports.utilitySubtitle,
            meta,
            kpis: [
              {
                label: dict.reports.kpis.utilities,
                value: fmt(s.totalUtilitiesCents),
                tone: 'positive',
              },
              { label: dict.reports.kpis.records, value: String(s.utilityEntryCount) },
              {
                label: dict.reports.kpis.totalBilled,
                value: fmt(s.totalBilledCents),
              },
              {
                label: dict.reports.kpis.collected,
                value: fmt(s.totalCollectedCents),
              },
            ],
            sections: [
              {
                heading: dict.reports.utilitySummaryTitle,
                headers: [...dict.reports.utilitySummaryHeaders],
                rows: overview.utilitySubtotals.map((u) => [
                  u.utilityName,
                  translateStatus(u.lineType),
                  translateStatus(u.billingMode),
                  u.unitLabel ?? '—',
                  String(u.entryCount),
                  fmtNum(u.totalQuantity),
                  fmt(u.totalAmountCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  String(overview.utilitySubtotals.reduce((acc, u) => acc + u.entryCount, 0)),
                  fmtNum(overview.utilitySubtotals.reduce((acc, u) => acc + u.totalQuantity, 0)),
                  fmt(overview.utilitySubtotals.reduce((acc, u) => acc + u.totalAmountCents, 0)),
                ],
                numericColumns: [4, 5, 6],
              },
              {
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
                  fmtNum(r.previousReading),
                  fmtNum(r.currentReading),
                  r.quantity !== null
                    ? `${fmtNum(r.quantity)}${r.unitLabel ? ` ${r.unitLabel}` : ''}`
                    : '—',
                  r.unitRateCents !== null ? fmt(r.unitRateCents) : '—',
                  fmt(r.amountCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  fmtNum(overview.utilityUsage.reduce((acc, r) => acc + (r.quantity ?? 0), 0)),
                  '',
                  fmt(overview.utilityUsage.reduce((acc, r) => acc + r.amountCents, 0)),
                ],
                numericColumns: [9, 10, 11, 12, 13],
              },
            ],
          }),
        };

      case 'invoice-tax-detail':
        return {
          defaultFileName: `invoices-taxes-${periodLabel.replaceAll(/\s+/g, '')}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.invoiceTaxTitle(periodLabel),
            subtitle: dict.reports.invoiceTaxSubtitle,
            meta,
            kpis: [
              { label: dict.reports.kpis.baseRent, value: fmt(s.totalBaseRentCents) },
              { label: dict.reports.kpis.vat, value: fmt(s.totalVatCents) },
              { label: dict.reports.kpis.withholding, value: fmt(s.totalWithholdingCents) },
              {
                label: dict.reports.kpis.outstanding,
                value: fmt(s.totalOutstandingCents),
                tone: s.totalOutstandingCents > 0 ? 'warning' : 'positive',
              },
            ],
            sections: [
              {
                headers: [...dict.reports.invoiceTaxHeaders],
                rows: overview.invoiceTaxDetails.map((r) => [
                  r.periodMonth,
                  r.dueDate.slice(0, 10),
                  r.buildingName,
                  formatFloorShortCode(r.floor),
                  r.roomNumber,
                  r.tenantName,
                  r.leaseNumber,
                  fmt(r.baseRentCents),
                  fmt(r.vatCents),
                  fmt(r.withholdingCents),
                  fmt(r.utilitiesTotalCents),
                  fmt(r.lateFeeCents),
                  fmt(r.amountCents),
                  fmt(r.paidCents),
                  fmt(r.outstandingCents),
                  translateStatus(r.status),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.baseRentCents, 0)),
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.vatCents, 0)),
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.withholdingCents, 0)),
                  fmt(
                    overview.invoiceTaxDetails.reduce((acc, r) => acc + r.utilitiesTotalCents, 0),
                  ),
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.lateFeeCents, 0)),
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.amountCents, 0)),
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.paidCents, 0)),
                  fmt(overview.invoiceTaxDetails.reduce((acc, r) => acc + r.outstandingCents, 0)),
                  '',
                ],
                numericColumns: [7, 8, 9, 10, 11, 12, 13, 14],
              },
            ],
          }),
        };

      case 'overdue-balances':
        return {
          defaultFileName: `overdue-balances-${periodLabel.replaceAll(/\s+/g, '')}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.overdueTitle,
            subtitle: dict.reports.overdueSubtitle(periodLabel),
            meta,
            kpis: [
              { label: dict.reports.kpis.records, value: String(overview.overdueBalances.length) },
              {
                label: dict.reports.kpis.outstanding,
                value: fmt(
                  overview.overdueBalances.reduce((acc, r) => acc + r.overdueAmountCents, 0),
                ),
                tone: 'warning',
              },
            ],
            sections: [
              {
                headers: [...dict.reports.overduePdfHeaders],
                rows: overview.overdueBalances.map((r) => [
                  r.leaseNumber,
                  r.buildingName,
                  formatFloorShortCode(r.floor),
                  r.roomNumber,
                  r.tenantName,
                  r.tenantPhone,
                  String(r.overdueChargeCount),
                  r.earliestDueDate.slice(0, 10),
                  String(r.daysOverdue),
                  r.agingBucket,
                  fmt(r.overdueAmountCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  '',
                  String(
                    overview.overdueBalances.reduce((acc, r) => acc + r.overdueChargeCount, 0),
                  ),
                  '',
                  '',
                  '',
                  fmt(overview.overdueBalances.reduce((acc, r) => acc + r.overdueAmountCents, 0)),
                ],
                numericColumns: [6, 8, 10],
              },
            ],
          }),
        };

      case 'building-occupancy':
        return {
          defaultFileName: `building-occupancy-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.occupancyTitle,
            subtitle: dict.reports.occupancySubtitle,
            meta,
            sections: [
              {
                headers: [...dict.reports.occupancyPdfHeaders],
                rows: overview.occupancy.map((r) => [
                  r.buildingCode,
                  r.buildingName,
                  String(r.totalRooms),
                  String(r.occupiedRooms),
                  String(r.vacantRooms),
                  `${r.occupancyRatePercent}%`,
                  fmtNum(r.totalSizeSqm),
                  fmt(r.monthlyPotentialCents),
                  fmt(r.activeContractRentCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  String(overview.occupancy.reduce((acc, r) => acc + r.totalRooms, 0)),
                  String(overview.occupancy.reduce((acc, r) => acc + r.occupiedRooms, 0)),
                  String(overview.occupancy.reduce((acc, r) => acc + r.vacantRooms, 0)),
                  '',
                  fmtNum(overview.occupancy.reduce((acc, r) => acc + r.totalSizeSqm, 0)),
                  fmt(overview.occupancy.reduce((acc, r) => acc + r.monthlyPotentialCents, 0)),
                  fmt(overview.occupancy.reduce((acc, r) => acc + r.activeContractRentCents, 0)),
                ],
                numericColumns: [2, 3, 4, 5, 6, 7, 8],
              },
              {
                heading: dict.reports.unitPerformanceTitle,
                headers: [...dict.reports.unitPerformanceHeaders],
                rows: overview.unitPerformance.map((r) => [
                  r.buildingCode,
                  r.buildingName,
                  formatFloorShortCode(r.floor),
                  r.roomNumber,
                  dict.roomTypeMap[r.roomType] ?? r.roomType,
                  fmtNum(r.sizeSqm),
                  fmt(r.monthlyRateCents),
                  r.ratePerSqmCents !== null ? fmt(r.ratePerSqmCents) : '—',
                  translateStatus(r.status),
                  r.activeTenantName ?? '—',
                  String(r.leaseCount),
                  fmt(r.billedCents),
                  fmt(r.utilitiesBilledCents),
                  fmt(r.collectedCents),
                  fmt(r.outstandingCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  fmtNum(overview.unitPerformance.reduce((acc, r) => acc + (r.sizeSqm ?? 0), 0)),
                  fmt(overview.unitPerformance.reduce((acc, r) => acc + r.monthlyRateCents, 0)),
                  '',
                  '',
                  '',
                  String(overview.unitPerformance.reduce((acc, r) => acc + r.leaseCount, 0)),
                  fmt(overview.unitPerformance.reduce((acc, r) => acc + r.billedCents, 0)),
                  fmt(overview.unitPerformance.reduce((acc, r) => acc + r.utilitiesBilledCents, 0)),
                  fmt(overview.unitPerformance.reduce((acc, r) => acc + r.collectedCents, 0)),
                  fmt(overview.unitPerformance.reduce((acc, r) => acc + r.outstandingCents, 0)),
                ],
                numericColumns: [5, 6, 7, 10, 11, 12, 13, 14],
              },
            ],
          }),
        };

      case 'account-statement':
        return {
          defaultFileName: `account-statement-${periodLabel.replaceAll(/\s+/g, '')}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.statementTitle(periodLabel),
            subtitle: dict.reports.statementSubtitle,
            meta,
            kpis: [
              { label: dict.reports.kpis.totalBilled, value: fmt(s.totalBilledCents) },
              {
                label: dict.reports.kpis.collected,
                value: fmt(s.totalCollectedCents),
                tone: 'positive',
              },
              {
                label: dict.reports.kpis.outstanding,
                value: fmt(s.totalOutstandingCents),
                tone: s.totalOutstandingCents > 0 ? 'warning' : 'neutral',
              },
              { label: dict.reports.kpis.records, value: String(overview.accountStatement.length) },
            ],
            sections: [
              {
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
                  r.debitCents > 0 ? fmt(r.debitCents) : '—',
                  r.creditCents > 0 ? fmt(r.creditCents) : '—',
                  fmt(r.runningBalanceCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  fmt(overview.accountStatement.reduce((acc, r) => acc + r.debitCents, 0)),
                  fmt(overview.accountStatement.reduce((acc, r) => acc + r.creditCents, 0)),
                  '',
                ],
                numericColumns: [10, 11, 12],
              },
            ],
          }),
        };

      case 'expense-statement':
        return {
          defaultFileName: `expense-statement-${periodLabel.replaceAll(/\s+/g, '')}-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.expenseTitle(periodLabel),
            subtitle: dict.reports.expenseSubtitle,
            meta,
            kpis: [
              {
                label: dict.reports.kpis.collected,
                value: fmt(s.totalCollectedCents),
                tone: 'positive',
              },
              {
                label: dict.reports.kpis.expenses,
                value: fmt(s.totalExpensesCents),
                tone: 'warning',
              },
              {
                label: dict.reports.kpis.netOperating,
                value: fmt(s.netOperatingCents),
                tone: s.netOperatingCents >= 0 ? 'positive' : 'warning',
              },
              { label: dict.reports.kpis.records, value: String(overview.expenseEntries.length) },
            ],
            sections: [
              {
                headers: [...dict.reports.expenseHeaders],
                rows: overview.expenseSummary.map((r) => [
                  r.category,
                  String(r.expenseCount),
                  fmt(r.totalAmountCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  String(overview.expenseSummary.reduce((acc, r) => acc + r.expenseCount, 0)),
                  fmt(overview.expenseSummary.reduce((acc, r) => acc + r.totalAmountCents, 0)),
                ],
                numericColumns: [1, 2],
              },
              {
                heading: dict.reports.expenseLedgerTitle,
                headers: [...dict.reports.expenseLedgerHeaders],
                rows: overview.expenseEntries.map((r) => [
                  r.expenseNumber,
                  r.expenseDate.slice(0, 10),
                  r.buildingName,
                  r.category,
                  r.title,
                  r.vendor ?? '—',
                  r.receiptRef ?? '—',
                  fmt(r.amountCents),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  '',
                  '',
                  fmt(overview.expenseEntries.reduce((acc, r) => acc + r.amountCents, 0)),
                ],
                numericColumns: [7],
              },
            ],
          }),
        };

      case 'tenant-roster': {
        const formatDualShort = (iso: string): string => {
          const dual = formatDualCalendarDate(iso, locale);
          return dual.ec ? `${dual.gc} (${dual.ec} EC)` : iso.slice(0, 10);
        };
        const formatSignedCents = (cents: number): string =>
          cents === 0 ? '—' : `${cents > 0 ? '+' : '-'}${fmt(Math.abs(cents))}`;

        return {
          defaultFileName: `tenant-roster-${stamp}.pdf`,
          html: buildPrintableHtmlDocument({
            locale,
            orientation: 'landscape',
            title: dict.reports.rosterTitle,
            subtitle: dict.reports.rosterSubtitle,
            meta,
            sections: [
              {
                headers: [...dict.reports.rosterPdfHeaders],
                rows: overview.tenantRoster.map((r) => [
                  r.fullName,
                  r.phone,
                  r.buildingName,
                  formatFloorShortCode(r.floor),
                  r.roomNumber,
                  fmtNum(r.sizeSqm),
                  r.leaseNumber,
                  translateStatus(r.leaseStatus),
                  String(r.renewalCount),
                  fmt(r.initialMonthlyRentCents),
                  fmt(r.monthlyRentCents),
                  fmt(r.balanceCents),
                  formatDualShort(r.leaseEndDate),
                ]),
                totalsRow: [
                  dict.totalLabel,
                  '',
                  '',
                  '',
                  '',
                  fmtNum(overview.tenantRoster.reduce((acc, r) => acc + (r.sizeSqm ?? 0), 0)),
                  '',
                  '',
                  String(overview.tenantRoster.reduce((acc, r) => acc + r.renewalCount, 0)),
                  fmt(overview.tenantRoster.reduce((acc, r) => acc + r.initialMonthlyRentCents, 0)),
                  fmt(overview.tenantRoster.reduce((acc, r) => acc + r.monthlyRentCents, 0)),
                  fmt(overview.tenantRoster.reduce((acc, r) => acc + r.balanceCents, 0)),
                  '',
                ],
                numericColumns: [5, 8, 9, 10, 11],
              },
              {
                heading: dict.reports.renewalHistoryTitle,
                headers: [...dict.reports.renewalHistoryHeaders],
                rows: overview.leaseRenewals.map((r) => [
                  r.leaseNumber,
                  r.buildingName,
                  `${formatFloorShortCode(r.floor)} #${r.roomNumber}`,
                  r.tenantName,
                  formatDualShort(r.renewedAt),
                  formatDualShort(r.previousEndDate),
                  formatDualShort(r.newEndDate),
                  fmt(r.previousMonthlyRentCents),
                  fmt(r.newMonthlyRentCents),
                  formatSignedCents(r.rentChangeCents),
                  [r.notes, r.performedByName].filter(Boolean).join(' • ') || '—',
                ]),
                totalsRow:
                  overview.leaseRenewals.length > 0
                    ? [
                        dict.totalLabel,
                        '',
                        '',
                        '',
                        '',
                        '',
                        '',
                        '',
                        '',
                        formatSignedCents(
                          overview.leaseRenewals.reduce((acc, r) => acc + r.rentChangeCents, 0),
                        ),
                        '',
                      ]
                    : undefined,
                numericColumns: [7, 8, 9],
              },
            ],
          }),
        };
      }
    }
  }
}
