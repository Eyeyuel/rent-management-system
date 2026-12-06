import { Module } from '@nestjs/common';
import { ExcelDocumentService } from '../../services/excel-document.service.js';
import { PdfTemplateService } from '../../services/pdf-template.service.js';
import { WordDocumentService } from '../../services/word-document.service.js';
import { DetailedAccrualService } from './detailed-accrual.service.js';
import { ManagementReportService } from './management-report.service.js';
import { ReportDataService } from './report-data.service.js';
import { ReportsController } from './reports.controller.js';

@Module({
  controllers: [ReportsController],
  providers: [
    ReportDataService,
    ManagementReportService,
    DetailedAccrualService,
    ExcelDocumentService,
    WordDocumentService,
    PdfTemplateService,
  ],
})
export class ReportsModule {}
