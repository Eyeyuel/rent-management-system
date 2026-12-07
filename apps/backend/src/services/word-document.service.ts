import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type {
  AppLanguage,
  DetailedAccrualReport,
  GeneratedDocumentResult,
  ManagementReportKind,
  ManagementReportsOverview,
} from '@rent/shared-types';
import {
  buildExportFileName,
  formatCalendarDateRange,
  formatCents,
  formatDualCalendarDate,
  formatFloorShortCode,
} from '@rent/shared-utils';
import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { fileTypeFromBuffer } from 'file-type';
import { getBackendTranslations, getIntlLocale } from '../common/i18n/backend-i18n.js';
import type { LeaseNoticeData } from '../modules/reports/report-data.service.js';
import { resolveExportsDir, type SampleReportData } from './report-document.types.js';
import {
  buildDetailedAccrualFileName,
  buildManagementReportFileName,
} from './report-scope-formatter.js';

const DOCX_FALLBACK_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const CELL_MARGINS = {
  top: 90,
  bottom: 90,
  left: 120,
  right: 120,
} as const;

const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
} as const;

function buildParagraphTable(headers: string[], rows: string[][], totalsRow?: string[]): Table {
  const primaryFill = BRAND_THEME_COLORS.primaryHex.replace('#', '');
  const bodyRows = rows.map(
    (cells, rowIdx) =>
      new TableRow({
        children: cells.map(
          (cellText) =>
            new TableCell({
              margins: CELL_MARGINS,
              shading:
                rowIdx % 2 === 1
                  ? { fill: 'F8FAFC', type: ShadingType.CLEAR, color: 'auto' }
                  : undefined,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: cellText, size: 17 })],
                }),
              ],
            }),
        ),
      }),
  );

  const footerRows =
    totalsRow && rows.length > 0
      ? [
          new TableRow({
            children: totalsRow.map(
              (cellText) =>
                new TableCell({
                  margins: CELL_MARGINS,
                  shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: cellText, bold: true, size: 17 })],
                    }),
                  ],
                }),
            ),
          }),
        ]
      : [];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (header) =>
            new TableCell({
              margins: CELL_MARGINS,
              shading: {
                fill: primaryFill,
                type: ShadingType.CLEAR,
                color: 'auto',
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: header,
                      bold: true,
                      color: 'FFFFFF',
                      size: 18,
                    }),
                  ],
                }),
              ],
            }),
        ),
      }),
      ...bodyRows,
      ...footerRows,
    ],
  });
}

function labeledLine(label: string, value: string): Paragraph {
  return new Paragraph({
    spacing: { after: 60 },
    children: [
      new TextRun({ text: `${label}: `, bold: true, size: 20 }),
      new TextRun({ text: value, size: 20 }),
    ],
  });
}

/**
 * Generates Word (.docx) documents from pre-fetched plain report data.
 */
@Injectable()
export class WordDocumentService {
  private async saveDocx(document: Document, fileName: string): Promise<GeneratedDocumentResult> {
    const exportsDir = resolveExportsDir();
    const stageDir = path.join(exportsDir, '.staging', randomUUID());
    await mkdir(stageDir, { recursive: true });

    const buffer = await Packer.toBuffer(document);
    const detected = await fileTypeFromBuffer(new Uint8Array(buffer));
    const mimeType = detected?.mime ?? DOCX_FALLBACK_MIME;

    const filePath = path.join(stageDir, fileName);
    await writeFile(filePath, buffer);

    return {
      filePath,
      fileName,
      mimeType,
      sizeBytes: buffer.byteLength,
    };
  }

  /**
   * Renders a formatted .docx summary document into the exports directory.
   */
  async generateSampleDocument(
    data: SampleReportData,
    locale: AppLanguage = 'en',
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const table = buildParagraphTable(
      [...dict.sample.headers],
      data.items.map((item) => [
        item.category,
        item.description,
        String(item.units),
        item.amount.toFixed(2),
      ]),
    );

    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: dict.sample.wordHeading,
              heading: HeadingLevel.HEADING_1,
            }),
            labeledLine(dict.generatedAtLabel, data.generatedAt),
            labeledLine(dict.generatedByLabel, data.generatedBy),
            labeledLine(
              dict.sample.databaseStatusLabel,
              data.databaseConfigured
                ? dict.sample.dbConnected(data.userCount, data.auditLogCount)
                : dict.sample.dbNotConfigured,
            ),
            new Paragraph({ text: '' }),
            table,
          ],
        },
      ],
    });

    return this.saveDocx(
      document,
      buildExportFileName(['Sample-Notice', data.generatedAt.slice(0, 10), locale], '.docx'),
    );
  }

  async generateLeaseAgreement(
    data: LeaseNoticeData,
    locale: AppLanguage = 'en',
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const [cov1, cov2, cov3] = dict.word.covenants(data.billingDay);

    const formatDualShort = (iso: string): string => {
      const dual = formatDualCalendarDate(iso, locale);
      return dual.ec ? `${dual.gc} (${dual.ec} EC)` : iso.slice(0, 10);
    };
    const formattedStart = formatDualShort(data.startDate);
    const formattedEnd = formatDualShort(data.endDate);
    const renewals = data.renewals ?? [];

    const termRows: [string, string][] = [
      [dict.word.leaseNumber, data.leaseNumber],
      [dict.word.buildingAddress, `${data.buildingName} (${data.buildingAddress})`],
      [
        dict.word.premisesRoom,
        `${dict.roomPrefix} ${data.roomNumber} (${dict.word.floorLabel(data.floor, data.roomType, data.sizeSqm)})`,
      ],
      [dict.word.tenantName, data.tenantName],
    ];
    if (data.tenantAmharicName) {
      termRows.push([dict.word.tenantAmharicName, data.tenantAmharicName]);
    }
    if (data.tenantBrandName) {
      termRows.push([dict.word.tenantBrandName, data.tenantBrandName]);
    }
    if (data.tenantTinNumber) {
      termRows.push([dict.word.tenantTinNumber, data.tenantTinNumber]);
    }
    if (data.tenantContactPerson) {
      termRows.push([dict.word.tenantContactPerson, data.tenantContactPerson]);
    }
    termRows.push(
      [
        dict.word.tenantPhone,
        data.tenantSecondaryPhone
          ? `${data.tenantPhone} / ${data.tenantSecondaryPhone}`
          : data.tenantPhone,
      ],
      [dict.word.idPassportRef, data.tenantIdNumber ?? dict.word.idOnFile],
      [dict.word.leaseTerm, dict.word.leaseTermRange(formattedStart, formattedEnd)],
      ...(renewals.length > 0 && data.initialMonthlyRentCents !== undefined
        ? [
            [
              dict.word.initialMonthlyRent,
              formatCents(data.initialMonthlyRentCents, 'ETB', intlLocale),
            ] as [string, string],
          ]
        : []),
      [dict.word.monthlyRent, formatCents(data.monthlyRentCents, 'ETB', intlLocale)],
      [dict.word.taxTermsLabel, dict.word.taxTermsValue(data.vatEnabled, data.withholdingRateBps)],
      [dict.word.securityDeposit, formatCents(data.depositCents, 'ETB', intlLocale)],
      [dict.word.paymentCycleLabel, dict.word.paymentCycleText(data.paymentFrequencyMonths ?? 1)],
      [dict.word.monthlyBillingDay, dict.word.billingDayText(data.billingDay)],
    );

    const termsTable = buildParagraphTable(
      [dict.word.contractTermHeader, dict.word.valueHeader],
      termRows,
    );

    const renewalSection: Array<Paragraph | Table> = [];
    if (renewals.length > 0) {
      renewalSection.push(
        new Paragraph({
          text: dict.word.renewalHistoryHeading,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 180, after: 80 },
        }),
        buildParagraphTable(
          [...dict.word.renewalHistoryHeaders],
          renewals.map((r) => {
            const deltaFormatted =
              r.rentChangeCents === 0
                ? '—'
                : `${r.rentChangeCents > 0 ? '+' : '-'}${formatCents(Math.abs(r.rentChangeCents), 'ETB', intlLocale)}`;
            return [
              formatDualShort(r.renewedAt),
              dict.word.leaseTermRange(
                formatDualShort(r.previousEndDate),
                formatDualShort(r.newEndDate),
              ),
              formatCents(r.previousMonthlyRentCents, 'ETB', intlLocale),
              `${formatCents(r.newMonthlyRentCents, 'ETB', intlLocale)} (${deltaFormatted})`,
              r.notes ?? '—',
            ];
          }),
        ),
      );
    }

    const utilitiesSection: Array<Paragraph | Table> = [
      new Paragraph({
        text: dict.word.utilitiesHeading,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 80 },
      }),
    ];

    if (data.utilities.length > 0) {
      utilitiesSection.push(
        buildParagraphTable(
          [...dict.word.utilitiesHeaders],
          data.utilities.map((u) => [
            u.name,
            dict.statusMap[u.lineType] ?? u.lineType,
            dict.statusMap[u.billingMode] ?? u.billingMode,
            u.billingMode === 'PER_SQM'
              ? formatCents(u.unitRateCents, 'ETB', intlLocale)
              : formatCents(u.fixedAmountCents, 'ETB', intlLocale),
            u.unitLabel ?? '—',
          ]),
        ),
      );
    } else {
      utilitiesSection.push(new Paragraph({ text: dict.word.noUtilitiesNote }));
    }

    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: dict.word.agreementHeading,
              heading: HeadingLevel.HEADING_1,
              spacing: { after: 120 },
            }),
            labeledLine(dict.word.agreementRef, data.leaseNumber),
            labeledLine(dict.word.issuedOn, data.generatedAt.slice(0, 10)),
            new Paragraph({ text: '' }),
            new Paragraph(
              dict.word.agreementPreamble(data.buildingName, data.tenantName, data.roomNumber),
            ),
            new Paragraph({ text: '' }),
            termsTable,
            ...renewalSection,
            ...utilitiesSection,
            new Paragraph({
              text: dict.word.covenantsHeading,
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 200, after: 80 },
            }),
            new Paragraph({ text: cov1, spacing: { after: 60 } }),
            new Paragraph({ text: cov2, spacing: { after: 60 } }),
            new Paragraph({ text: cov3, spacing: { after: 120 } }),
            labeledLine(dict.word.preparedBy, data.generatedBy),
          ],
        },
      ],
    });

    return this.saveDocx(
      document,
      buildExportFileName(
        ['Lease-Agreement', data.tenantName, `Rm${data.roomNumber}`, data.leaseNumber, locale],
        '.docx',
      ),
    );
  }

  async generateOverdueNotice(
    data: LeaseNoticeData,
    locale: AppLanguage = 'en',
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const outstandingBalance = formatCents(Math.max(0, data.balanceCents), 'ETB', intlLocale);

    const rows =
      data.overdueCharges.length > 0
        ? data.overdueCharges.map((c) => [
            c.periodMonth,
            c.dueDate,
            formatCents(c.amountCents, 'ETB', intlLocale),
            formatCents(c.paidCents, 'ETB', intlLocale),
            formatCents(c.outstandingCents, 'ETB', intlLocale),
          ])
        : [
            [
              dict.word.currentBalanceLabel,
              data.endDate,
              formatCents(data.totalChargedCents, 'ETB', intlLocale),
              formatCents(data.totalPaidCents, 'ETB', intlLocale),
              outstandingBalance,
            ],
          ];

    if (data.overdueCharges.length > 0) {
      const totalOverdueBilled = data.overdueCharges.reduce((s, c) => s + c.amountCents, 0);
      const totalOverduePaid = data.overdueCharges.reduce((s, c) => s + c.paidCents, 0);
      const totalOverdueOut = data.overdueCharges.reduce((s, c) => s + c.outstandingCents, 0);
      rows.push([
        dict.word.overdueSummaryLabel,
        '',
        formatCents(totalOverdueBilled, 'ETB', intlLocale),
        formatCents(totalOverduePaid, 'ETB', intlLocale),
        formatCents(totalOverdueOut, 'ETB', intlLocale),
      ]);
    }

    const breakdownTable = buildParagraphTable([...dict.word.overdueHeaders], rows);

    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: dict.word.overdueHeading,
              heading: HeadingLevel.HEADING_1,
              spacing: { after: 120 },
            }),
            labeledLine(dict.word.noticeDate, data.generatedAt.slice(0, 10)),
            labeledLine(dict.word.tenantLabel, `${data.tenantName} (${data.tenantPhone})`),
            labeledLine(
              dict.word.premisesLabel,
              `${data.buildingName} — ${dict.roomPrefix} ${data.roomNumber}`,
            ),
            labeledLine(dict.word.leaseRefLabel, data.leaseNumber),
            new Paragraph({ text: '' }),
            new Paragraph(dict.word.overdueIntro(data.tenantName, outstandingBalance)),
            new Paragraph({ text: '' }),
            breakdownTable,
            new Paragraph({ text: '' }),
            labeledLine(dict.word.issuedBy, data.generatedBy),
          ],
        },
      ],
    });

    return this.saveDocx(
      document,
      buildExportFileName(
        [
          'Overdue-Notice',
          data.tenantName,
          `Rm${data.roomNumber}`,
          data.generatedAt.slice(0, 10),
          locale,
        ],
        '.docx',
      ),
    );
  }

  async generateManagementReportDocument(
    kind: ManagementReportKind,
    data: ManagementReportsOverview,
    locale: AppLanguage = 'en',
    generatedBy = 'Administrator',
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const mgmt = dict.managementReports;
    const intlLocale = getIntlLocale(locale);
    const fmt = (cents: number): string => formatCents(cents, 'ETB', intlLocale);
    const fmtDual = (iso: string): string => {
      const dual = formatDualCalendarDate(iso, locale);
      return dual.ec ? `${dual.gc} (${dual.ec} EC)` : iso.slice(0, 10);
    };

    const selectedBuilding = data.selectedBuildingId
      ? (data.availableBuildings.find((b) => b.id === data.selectedBuildingId)?.name ??
        mgmt.allBuildingsScope)
      : mgmt.allBuildingsScope;

    let heading = '';
    let subtitle = '';
    const kpiSummary: Array<[string, string]> = [];
    const sections: Array<{
      title: string;
      headers: string[];
      rows: string[][];
      totalsRow?: string[];
    }> = [];

    switch (kind) {
      case 'uncollected-accrual':
        heading = mgmt.uncollectedTitle;
        subtitle = mgmt.uncollectedSubtitle(data.asOfDate);
        kpiSummary.push(
          [mgmt.kpis.unpaid, fmt(data.uncollected.totalUnpaidCents)],
          [mgmt.kpis.underLitigation, fmt(data.uncollected.totalUnderLitigationCents)],
          [mgmt.kpis.totalArrears, fmt(data.uncollected.grandTotalCents)],
          [mgmt.kpis.overdueCases, String(data.uncollected.overdueTenantCount)],
        );
        for (const group of data.uncollected.buildings) {
          sections.push({
            title: `${group.buildingName} (${group.buildingCode})`,
            headers: [...mgmt.uncollectedHeaders],
            rows: group.rows.map((r, idx) => [
              String(idx + 1),
              r.tenantBrandName && r.tenantBrandName !== r.tenantName
                ? `${r.tenantName} (${r.tenantBrandName})`
                : r.tenantName,
              r.roomNumber,
              r.areaSqm !== null ? String(r.areaSqm) : '—',
              r.unitPricePerSqmWithVatCents !== null ? fmt(r.unitPricePerSqmWithVatCents) : '—',
              String(r.overdueMonths),
              fmt(r.monthlyRentBeforeVatCents),
              fmt(r.monthlyRentWithVatCents),
              mgmt.daysValue(r.daysOverdue),
              fmt(r.unpaidCents),
              fmt(r.underLitigationCents),
              fmt(r.totalCents),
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
              fmt(group.unpaidCents),
              fmt(group.underLitigationCents),
              fmt(group.totalCents),
            ],
          });
        }
        break;

      case 'rent-collected':
        heading = mgmt.collectedTitle;
        subtitle = mgmt.collectedSubtitle(data.collectedFromDate, data.collectedToDate);
        kpiSummary.push(
          [mgmt.kpis.rentCollected, fmt(data.collected.totalRentCollectedCents)],
          [mgmt.kpis.guaranteeDeposit, fmt(data.collected.totalGuaranteeCents)],
          [mgmt.kpis.totalCollected, fmt(data.collected.grandTotalCents)],
          [mgmt.kpis.paymentEntries, String(data.collected.entryCount)],
        );
        for (const group of data.collected.buildings) {
          sections.push({
            title: `${group.buildingName} (${group.buildingCode})`,
            headers: [...mgmt.collectedHeaders],
            rows: group.rows.map((r, idx) => [
              String(idx + 1),
              r.tenantBrandName && r.tenantBrandName !== r.tenantName
                ? `${r.tenantName} (${r.tenantBrandName})`
                : r.tenantName,
              r.roomNumber,
              r.leaseNumber,
              fmt(r.rentCollectedCents),
              fmt(r.guaranteeCents),
              fmt(r.totalCents),
              fmtDual(r.paidAt),
              r.bankName || (dict.statusMap[r.paymentMethod] ?? r.paymentMethod),
              r.referenceNumber ?? r.entryNumber,
            ]),
            totalsRow: [
              dict.totalLabel,
              '',
              '',
              '',
              fmt(group.rentCollectedCents),
              fmt(group.guaranteeCents),
              fmt(group.totalCents),
              '',
              '',
              '',
            ],
          });
        }
        if (data.collected.bankBreakdown.length > 0) {
          sections.push({
            title: mgmt.bankSummaryTitle,
            headers: [...mgmt.bankSummaryHeaders],
            rows: data.collected.bankBreakdown.map((b) => [
              dict.statusMap[b.bankName] ?? b.bankName,
              String(b.paymentCount),
              fmt(b.rentCollectedCents),
              fmt(b.guaranteeCents),
              fmt(b.totalCents),
            ]),
            totalsRow: [
              dict.totalLabel,
              String(data.collected.entryCount),
              fmt(data.collected.totalRentCollectedCents),
              fmt(data.collected.totalGuaranteeCents),
              fmt(data.collected.grandTotalCents),
            ],
          });
        }
        break;

      case 'expected-vs-collected':
        heading = mgmt.expectedTitle(data.expectedMonth);
        subtitle = mgmt.expectedSubtitle;
        kpiSummary.push(
          [mgmt.kpis.expectedTotal, fmt(data.expected.totalExpectedCents)],
          [mgmt.kpis.collectedAmount, fmt(data.expected.totalCollectedCents)],
          [mgmt.kpis.remainingBalance, fmt(data.expected.totalRemainingCents)],
          [
            mgmt.kpis.collectionRate,
            data.expected.collectionRatePercent !== null
              ? `${data.expected.collectionRatePercent}%`
              : '—',
          ],
        );
        for (const group of data.expected.buildings) {
          sections.push({
            title: `${group.buildingName} (${group.buildingCode})`,
            headers: [...mgmt.expectedHeaders],
            rows: group.rows.map((r, idx) => [
              String(idx + 1),
              r.tenantBrandName && r.tenantBrandName !== r.tenantName
                ? `${r.tenantName} (${r.tenantBrandName})`
                : r.tenantName,
              r.roomNumber,
              r.areaSqm !== null ? String(r.areaSqm) : '—',
              `${r.contractStartDate.slice(0, 10)} → ${r.contractEndDate.slice(0, 10)}`,
              r.lastPaymentStartDate && r.lastPaymentEndDate
                ? `${r.lastPaymentStartDate.slice(0, 10)} → ${r.lastPaymentEndDate.slice(0, 10)}`
                : '—',
              String(r.cycleMonths),
              fmt(r.monthlyRentBeforeVatCents),
              fmt(r.expectedTotalCents),
              fmt(r.collectedCents),
              fmt(r.remainingUncollectedCents),
              r.referenceNumber ?? '—',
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
              fmt(group.expectedTotalCents),
              fmt(group.collectedCents),
              fmt(group.remainingUncollectedCents),
              '',
            ],
          });
        }
        break;
    }

    const bodyChildren: Array<Paragraph | Table> = [
      new Paragraph({
        text: heading,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 80 },
      }),
      new Paragraph({
        children: [new TextRun({ text: subtitle, italics: true, color: '475569', size: 20 })],
        spacing: { after: 100 },
      }),
      labeledLine(dict.scopeFilters.building, selectedBuilding),
      labeledLine(dict.generatedByLabel, generatedBy),
      labeledLine(dict.generatedAtLabel, data.generatedAt.slice(0, 10)),
      new Paragraph({ text: '' }),
      buildParagraphTable(
        kpiSummary.map(([k]) => k),
        [kpiSummary.map(([, v]) => v)],
      ),
    ];

    for (const sec of sections) {
      bodyChildren.push(
        new Paragraph({
          text: sec.title,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 100 },
        }),
      );
      bodyChildren.push(buildParagraphTable(sec.headers, sec.rows, sec.totalsRow));
    }

    if (sections.length === 0) {
      bodyChildren.push(
        new Paragraph({
          text: dict.noRecordsFilter,
          spacing: { before: 160, after: 160 },
        }),
      );
    }

    bodyChildren.push(
      new Paragraph({ text: '' }),
      labeledLine(dict.preparedByLabel, generatedBy),
      labeledLine(mgmt.approvedBy, '____________________________'),
    );

    const document = new Document({
      sections: [
        {
          properties: {
            page: {
              size: {
                orientation: PageOrientation.LANDSCAPE,
              },
            },
          },
          children: bodyChildren,
        },
      ],
    });

    return this.saveDocx(document, buildManagementReportFileName(kind, data, locale, '.docx'));
  }

  async generateDetailedAccrualDocument(
    data: DetailedAccrualReport,
    locale: AppLanguage = 'en',
    generatedBy = 'System Admin',
  ): Promise<GeneratedDocumentResult> {
    const dict = getBackendTranslations(locale);
    const da = dict.detailedAccrual;
    const intlLocale = getIntlLocale(locale);
    const fmt = (cents: number): string => formatCents(cents, 'ETB', intlLocale);

    const asOfDual = formatDualCalendarDate(data.asOfDate, locale);
    const asOfLabelText = asOfDual.ec ? `${asOfDual.gc} (${asOfDual.ec})` : data.asOfDate;
    const selectedBuilding = data.selectedBuildingId
      ? data.availableBuildings.find((b) => b.id === data.selectedBuildingId)?.name
      : undefined;

    const kpiTable = buildParagraphTable(
      [
        da.kpis.totalAccrual,
        da.kpis.nextInvoicesTotal,
        da.kpis.unearnedBilled,
        da.kpis.monthlyRentTotal,
        da.kpis.overdueAccounts,
      ],
      [
        [
          fmt(data.totals.totalAccrualCents),
          fmt(data.totals.totalNextInvoicesCents),
          fmt(data.totals.totalUnearnedCents),
          fmt(data.totals.totalPricePerMonthCents),
          String(data.totals.rowCount),
        ],
      ],
    );

    const renderRangeText = (startIso: string, endIso: string): string => {
      const r = formatCalendarDateRange(startIso, endIso, data.calendarMode);
      return r.secondary ? `${r.primary} (${r.secondary})` : r.primary;
    };

    const bodyChildren: Array<Paragraph | Table> = [
      new Paragraph({
        text: selectedBuilding ?? da.allBuildingsTitle,
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 80 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: da.reportUntil(asOfLabelText),
            italics: true,
            color: '475569',
            size: 20,
          }),
        ],
        spacing: { after: 100 },
      }),
      labeledLine(da.meta.building, selectedBuilding ?? dict.managementReports.allBuildingsScope),
      labeledLine(
        da.meta.floor,
        data.selectedFloor !== null ? formatFloorShortCode(data.selectedFloor) : da.meta.allFloors,
      ),
      labeledLine(da.meta.litigation, da.meta.litigationLabels[data.litigationScope]),
      labeledLine(da.meta.calendarMode, da.meta.calendarLabels[data.calendarMode]),
      labeledLine(dict.generatedByLabel, generatedBy),
      new Paragraph({ text: '' }),
      kpiTable,
    ];

    for (const group of data.buildings) {
      if (data.buildings.length > 1) {
        bodyChildren.push(
          new Paragraph({
            text: `${group.buildingName} (${group.buildingCode})`,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 220, after: 100 },
          }),
        );
      } else {
        bodyChildren.push(new Paragraph({ text: '' }));
      }

      const groupHeaderRow = new TableRow({
        tableHeader: true,
        children: [
          new TableCell({
            columnSpan: 10,
            margins: CELL_MARGINS,
            shading: { fill: 'DCE8F6', type: ShadingType.CLEAR, color: 'auto' },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: da.accrualGroupLabel,
                    bold: true,
                    color: '1E3A5F',
                    size: 17,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            columnSpan: 3,
            margins: CELL_MARGINS,
            shading: { fill: 'D4EEF0', type: ShadingType.CLEAR, color: 'auto' },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: da.nextInvoicesGroupLabel,
                    bold: true,
                    color: '0F5156',
                    size: 17,
                  }),
                ],
              }),
            ],
          }),
        ],
      });

      const columnHeaderRow = new TableRow({
        tableHeader: true,
        children: da.headers.map(
          (header, idx) =>
            new TableCell({
              margins: CELL_MARGINS,
              shading: {
                fill: idx >= 10 ? '9AD7DC' : 'B8D0EB',
                type: ShadingType.CLEAR,
                color: 'auto',
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: header,
                      bold: true,
                      color: idx >= 10 ? '083344' : '0F172A',
                      size: 16,
                    }),
                  ],
                }),
              ],
            }),
        ),
      });

      const bodyRows = group.rows.map((row, idx) => {
        const tenantLabel =
          row.tenantBrandName && row.tenantBrandName !== row.tenantName
            ? `${row.tenantName} (${row.tenantBrandName})`
            : row.tenantName;
        const cells = [
          String(idx + 1),
          tenantLabel,
          row.roomNumber,
          row.sqmPriceCents !== null ? fmt(row.sqmPriceCents) : '0.00',
          row.areaSqm !== null ? row.areaSqm.toFixed(2) : '—',
          fmt(row.pricePerMonthCents),
          fmt(row.serviceChargeMonthlyCents),
          renderRangeText(row.contractStartDate, row.contractEndDate),
          da.daysSuffix(row.daysOverdue),
          fmt(row.accrualCents),
          String(row.nextInvoiceMonths),
          renderRangeText(row.paymentDurationStart, row.paymentDurationEnd),
          fmt(row.nextInvoicesTotalCents),
        ];
        return new TableRow({
          children: cells.map(
            (text, colIdx) =>
              new TableCell({
                margins: CELL_MARGINS,
                shading:
                  colIdx >= 10
                    ? { fill: 'F0FAFB', type: ShadingType.CLEAR, color: 'auto' }
                    : idx % 2 === 1
                      ? { fill: 'F8FAFC', type: ShadingType.CLEAR, color: 'auto' }
                      : undefined,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text, size: 15 })],
                  }),
                ],
              }),
          ),
        });
      });

      const totalsCells = [
        dict.totalLabel,
        '',
        '',
        '',
        group.totalAreaSqm.toFixed(2),
        fmt(group.totalPricePerMonthCents),
        fmt(group.totalServiceChargeCents),
        '',
        '',
        fmt(group.totalAccrualCents),
        '',
        dict.totalLabel,
        fmt(group.totalNextInvoicesCents),
      ];
      const totalsRow = new TableRow({
        children: totalsCells.map(
          (text, colIdx) =>
            new TableCell({
              margins: CELL_MARGINS,
              shading: {
                fill: colIdx >= 10 ? 'D4EEF0' : 'DCE8F6',
                type: ShadingType.CLEAR,
                color: 'auto',
              },
              children: [
                new Paragraph({
                  children: [new TextRun({ text, bold: true, size: 15 })],
                }),
              ],
            }),
        ),
      });

      bodyChildren.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: TABLE_BORDERS,
          rows: [groupHeaderRow, columnHeaderRow, ...bodyRows, totalsRow],
        }),
      );
    }

    if (data.buildings.length === 0) {
      bodyChildren.push(
        new Paragraph({
          text: dict.noRecordsFilter,
          spacing: { before: 160, after: 160 },
        }),
      );
    }

    bodyChildren.push(
      new Paragraph({ text: '' }),
      labeledLine(dict.preparedByLabel, generatedBy),
      labeledLine(dict.managementReports.approvedBy, '____________________________'),
    );

    const document = new Document({
      sections: [
        {
          properties: {
            page: {
              size: {
                orientation: PageOrientation.LANDSCAPE,
              },
            },
          },
          children: bodyChildren,
        },
      ],
    });

    return this.saveDocx(document, buildDetailedAccrualFileName(data, locale, '.docx'));
  }
}
