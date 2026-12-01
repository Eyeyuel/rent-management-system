import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import type { AppLanguage, GeneratedDocumentResult } from '@rent/shared-types';
import { formatCents } from '@rent/shared-utils';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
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

function buildParagraphTable(headers: string[], rows: string[][]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (header) =>
            new TableCell({
              children: [
                new Paragraph({
                  children: [new TextRun({ text: header, bold: true })],
                }),
              ],
            }),
        ),
      }),
      ...rows.map(
        (cells) =>
          new TableRow({
            children: cells.map(
              (cellText) =>
                new TableCell({
                  children: [new Paragraph(cellText)],
                }),
            ),
          }),
      ),
    ],
  });
}

function labeledLine(label: string, value: string): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text: `${label}: `, bold: true }), new TextRun(value)],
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

    const termsTable = buildParagraphTable(
      [dict.word.contractTermHeader, dict.word.valueHeader],
      [
        [dict.word.leaseNumber, data.leaseNumber],
        [dict.word.buildingAddress, `${data.buildingName} (${data.buildingAddress})`],
        [
          dict.word.premisesRoom,
          `${dict.roomPrefix} ${data.roomNumber} (${dict.word.floorLabel(data.floor, data.roomType)})`,
        ],
        [dict.word.tenantName, data.tenantName],
        [dict.word.tenantPhone, data.tenantPhone],
        [dict.word.idPassportRef, data.tenantIdNumber ?? dict.word.idOnFile],
        [dict.word.leaseTerm, dict.word.leaseTermRange(data.startDate, data.endDate)],
        [dict.word.monthlyRent, formatCents(data.monthlyRentCents, 'ETB', intlLocale)],
        [dict.word.securityDeposit, formatCents(data.depositCents, 'ETB', intlLocale)],
        [dict.word.monthlyBillingDay, dict.word.billingDayText(data.billingDay)],
      ],
    );

    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: dict.word.agreementHeading,
              heading: HeadingLevel.HEADING_1,
            }),
            labeledLine(dict.word.agreementRef, data.leaseNumber),
            labeledLine(dict.word.issuedOn, data.generatedAt.slice(0, 10)),
            new Paragraph({ text: '' }),
            new Paragraph(
              dict.word.agreementPreamble(data.buildingName, data.tenantName, data.roomNumber),
            ),
            new Paragraph({ text: '' }),
            termsTable,
            new Paragraph({ text: '' }),
            new Paragraph({
              text: dict.word.covenantsHeading,
              heading: HeadingLevel.HEADING_2,
            }),
            new Paragraph(cov1),
            new Paragraph(cov2),
            new Paragraph(cov3),
            new Paragraph({ text: '' }),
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

    const breakdownTable = buildParagraphTable([...dict.word.overdueHeaders], rows);

    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: dict.word.overdueHeading,
              heading: HeadingLevel.HEADING_1,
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
