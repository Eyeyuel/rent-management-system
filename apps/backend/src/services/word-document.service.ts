import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type { AppLanguage, GeneratedDocumentResult } from '@rent/shared-types';
import { formatCents, formatDualCalendarDate } from '@rent/shared-utils';
import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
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

function buildParagraphTable(headers: string[], rows: string[][]): Table {
  const primaryFill = BRAND_THEME_COLORS.primaryHex.replace('#', '');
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
                      size: 20,
                    }),
                  ],
                }),
              ],
            }),
        ),
      }),
      ...rows.map(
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
                      children: [new TextRun({ text: cellText, size: 19 })],
                    }),
                  ],
                }),
            ),
          }),
      ),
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
    await mkdir(exportsDir, { recursive: true });

    const buffer = await Packer.toBuffer(document);
    const detected = await fileTypeFromBuffer(new Uint8Array(buffer));
    const mimeType = detected?.mime ?? DOCX_FALLBACK_MIME;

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

    const timestamp = data.generatedAt.replaceAll(/[:.]/g, '-');
    return this.saveDocx(document, `sample-notice-${timestamp}.docx`);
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

    const stamp = data.generatedAt.slice(0, 10);
    return this.saveDocx(document, `lease-agreement-${data.leaseNumber}-${stamp}.docx`);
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

    const stamp = data.generatedAt.slice(0, 10);
    return this.saveDocx(document, `overdue-notice-${data.leaseNumber}-${stamp}.docx`);
  }
}
