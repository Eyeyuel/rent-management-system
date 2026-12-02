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
  ExcelInspectionResult,
  GeneratedDocumentResult,
  PdfTemplatePayload,
  ReportsOverview,
} from '@rent/shared-types';
import {
  exportDomainReportSchema,
  leaseDocumentSchema,
  reportFilterSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { RequestLocale } from '../../common/i18n/request-locale.decorator.js';
import { ExcelDocumentService } from '../../services/excel-document.service.js';
import { PdfTemplateService } from '../../services/pdf-template.service.js';
import { WordDocumentService } from '../../services/word-document.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ReportDataService } from './report-data.service.js';

const inspectExcelSchema = z.object({
  filePath: z.string().trim().min(1, 'File path is required'),
});

class InspectExcelDto extends createZodDto(inspectExcelSchema) {}
class ReportFilterDto extends createZodDto(reportFilterSchema) {}
class ExportDomainReportDto extends createZodDto(exportDomainReportSchema) {}
class LeaseDocumentDto extends createZodDto(leaseDocumentSchema) {}

@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportDataService: ReportDataService,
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
