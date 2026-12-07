import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import type {
  AppLanguage,
  AuthUserSummary,
  BatchGeneratedDocumentsResult,
  DetailedAccrualReport,
  ExcelInspectionResult,
  GeneratedDocumentResult,
  ManagementReportsOverview,
  PdfTemplatePayload,
  ReportsOverview,
} from '@rent/shared-types';
import {
  batchLeaseDocumentsSchema,
  detailedAccrualFilterSchema,
  exportDomainReportSchema,
  exportManagementReportSchema,
  leaseDocumentSchema,
  managementReportFilterSchema,
  reportFilterSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { RequestLocale } from '../../common/i18n/request-locale.decorator.js';
import { ExcelDocumentService } from '../../services/excel-document.service.js';
import { PdfTemplateService } from '../../services/pdf-template.service.js';
import { WordDocumentService } from '../../services/word-document.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DetailedAccrualService } from './detailed-accrual.service.js';
import { ManagementReportService } from './management-report.service.js';
import { ReportDataService } from './report-data.service.js';

const inspectExcelSchema = z.object({
  filePath: z.string().trim().min(1, 'File path is required'),
});

class InspectExcelDto extends createZodDto(inspectExcelSchema) {}
class ReportFilterDto extends createZodDto(reportFilterSchema) {}
class ExportDomainReportDto extends createZodDto(exportDomainReportSchema) {}
class ManagementReportFilterDto extends createZodDto(managementReportFilterSchema) {}
class ExportManagementReportDto extends createZodDto(exportManagementReportSchema) {}
class DetailedAccrualFilterDto extends createZodDto(detailedAccrualFilterSchema) {}
class LeaseDocumentDto extends createZodDto(leaseDocumentSchema) {}
class BatchLeaseDocumentsDto extends createZodDto(batchLeaseDocumentsSchema) {}

@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportDataService: ReportDataService,
    private readonly managementReportService: ManagementReportService,
    private readonly detailedAccrualService: DetailedAccrualService,
    private readonly excelDocumentService: ExcelDocumentService,
    private readonly wordDocumentService: WordDocumentService,
    private readonly pdfTemplateService: PdfTemplateService,
  ) {}

  @Get('overview')
  getOverview(@Query() query: ReportFilterDto): Promise<ReportsOverview> {
    return this.reportDataService.getReportsOverview(query);
  }

  @Post('export-excel')
  @HttpCode(HttpStatus.OK)
  async exportDomainExcel(
    @Body() body: ExportDomainReportDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const overview = await this.reportDataService.getReportsOverview(body);
    return this.excelDocumentService.generateDomainReportWorkbook(
      body.kind,
      overview,
      locale,
      user.fullName || user.username,
    );
  }

  @Post('export-pdf-html')
  @HttpCode(HttpStatus.OK)
  async exportDomainPdfHtml(
    @Body() body: ExportDomainReportDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const overview = await this.reportDataService.getReportsOverview(body);
    return this.pdfTemplateService.buildDomainReportHtml(
      body.kind,
      overview,
      user.fullName || user.username,
      locale,
    );
  }

  @Get('management')
  getManagementReports(
    @Query() query: ManagementReportFilterDto,
  ): Promise<ManagementReportsOverview> {
    return this.managementReportService.getManagementReports(query);
  }

  @Post('management/export-excel')
  @HttpCode(HttpStatus.OK)
  async exportManagementExcel(
    @Body() body: ExportManagementReportDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.managementReportService.getManagementReports(body);
    return this.excelDocumentService.generateManagementReportWorkbook(
      body.kind,
      data,
      locale,
      user.fullName || user.username,
    );
  }

  @Post('management/export-word')
  @HttpCode(HttpStatus.OK)
  async exportManagementWord(
    @Body() body: ExportManagementReportDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.managementReportService.getManagementReports(body);
    return this.wordDocumentService.generateManagementReportDocument(
      body.kind,
      data,
      locale,
      user.fullName || user.username,
    );
  }

  @Post('management/export-pdf-html')
  @HttpCode(HttpStatus.OK)
  async exportManagementPdfHtml(
    @Body() body: ExportManagementReportDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const data = await this.managementReportService.getManagementReports(body);
    return this.pdfTemplateService.buildManagementReportHtml(
      body.kind,
      data,
      user.fullName || user.username,
      locale,
    );
  }

  @Get('detailed-accrual')
  getDetailedAccrual(@Query() query: DetailedAccrualFilterDto): Promise<DetailedAccrualReport> {
    return this.detailedAccrualService.getDetailedAccrualReport(query);
  }

  @Post('detailed-accrual/export-excel')
  @HttpCode(HttpStatus.OK)
  async exportDetailedAccrualExcel(
    @Body() body: DetailedAccrualFilterDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.detailedAccrualService.getDetailedAccrualReport(body);
    return this.excelDocumentService.generateDetailedAccrualWorkbook(
      data,
      locale,
      user.fullName || user.username,
    );
  }

  @Post('detailed-accrual/export-word')
  @HttpCode(HttpStatus.OK)
  async exportDetailedAccrualWord(
    @Body() body: DetailedAccrualFilterDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.detailedAccrualService.getDetailedAccrualReport(body);
    return this.wordDocumentService.generateDetailedAccrualDocument(
      data,
      locale,
      user.fullName || user.username,
    );
  }

  @Post('detailed-accrual/export-pdf-html')
  @HttpCode(HttpStatus.OK)
  async exportDetailedAccrualPdfHtml(
    @Body() body: DetailedAccrualFilterDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const data = await this.detailedAccrualService.getDetailedAccrualReport(body);
    return this.pdfTemplateService.buildDetailedAccrualHtml(
      data,
      locale,
      user.fullName || user.username,
    );
  }

  @Post('lease-agreement-word')
  @HttpCode(HttpStatus.OK)
  async exportLeaseAgreementWord(
    @Body() body: LeaseDocumentDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.reportDataService.getLeaseNoticeData(
      body.leaseId,
      user.fullName || user.username,
    );
    return this.wordDocumentService.generateLeaseAgreement(data, locale);
  }

  @Post('lease-agreement-word/batch')
  @HttpCode(HttpStatus.OK)
  async exportBatchLeaseAgreementsWord(
    @Body() body: BatchLeaseDocumentsDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<BatchGeneratedDocumentsResult> {
    const uniqueLeaseIds = Array.from(
      new Set(body.leaseIds.map((id) => id.trim()).filter(Boolean)),
    );
    const actor = user.fullName || user.username;
    const items: GeneratedDocumentResult[] = [];
    for (const leaseId of uniqueLeaseIds) {
      const data = await this.reportDataService.getLeaseNoticeData(leaseId, actor);
      items.push(await this.wordDocumentService.generateLeaseAgreement(data, locale));
    }
    return { items };
  }

  @Post('overdue-notice-word')
  @HttpCode(HttpStatus.OK)
  async exportOverdueNoticeWord(
    @Body() body: LeaseDocumentDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.reportDataService.getLeaseNoticeData(
      body.leaseId,
      user.fullName || user.username,
    );
    return this.wordDocumentService.generateOverdueNotice(data, locale);
  }

  @Post('overdue-notice-word/batch')
  @HttpCode(HttpStatus.OK)
  async exportBatchOverdueNoticesWord(
    @Body() body: BatchLeaseDocumentsDto,
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<BatchGeneratedDocumentsResult> {
    const uniqueLeaseIds = Array.from(
      new Set(body.leaseIds.map((id) => id.trim()).filter(Boolean)),
    );
    const actor = user.fullName || user.username;
    const items: GeneratedDocumentResult[] = [];
    for (const leaseId of uniqueLeaseIds) {
      const data = await this.reportDataService.getLeaseNoticeData(leaseId, actor);
      items.push(await this.wordDocumentService.generateOverdueNotice(data, locale));
    }
    return { items };
  }

  @Post('sample-excel')
  @HttpCode(HttpStatus.OK)
  async generateSampleExcel(
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.reportDataService.getSampleReportData(user.fullName || user.username);
    return this.excelDocumentService.generateSampleWorkbook(data, locale);
  }

  @Post('sample-excel-inspect')
  @HttpCode(HttpStatus.OK)
  async inspectSampleExcel(@Body() body: InspectExcelDto): Promise<ExcelInspectionResult> {
    try {
      return await this.excelDocumentService.inspectWorkbook(body.filePath);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Unable to inspect workbook',
      );
    }
  }

  @Post('sample-word')
  @HttpCode(HttpStatus.OK)
  async generateSampleWord(
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const data = await this.reportDataService.getSampleReportData(user.fullName || user.username);
    return this.wordDocumentService.generateSampleDocument(data, locale);
  }

  @Post('sample-pdf-html')
  @HttpCode(HttpStatus.OK)
  async generateSamplePdfHtml(
    @CurrentUser() user: AuthUserSummary,
    @RequestLocale() locale: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const data = await this.reportDataService.getSampleReportData(user.fullName || user.username);
    return this.pdfTemplateService.buildSampleReportHtml(data, locale);
  }
}
