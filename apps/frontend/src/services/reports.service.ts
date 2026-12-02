import type {
  ExcelInspectionResult,
  GeneratedDocumentResult,
  PdfTemplatePayload,
  ReportsOverview,
} from '@rent/shared-types';
import type { ExportDomainReportInput, ReportFilterInput } from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

function serializeReportFilters(params: ReportFilterInput): URLSearchParams {
  const query = new URLSearchParams();
  if (params.month) query.set('month', params.month);
  if (params.fromMonth) query.set('fromMonth', params.fromMonth);
  if (params.toMonth) query.set('toMonth', params.toMonth);
  if (params.buildingId) query.set('buildingId', params.buildingId);
  if (params.floor !== undefined) query.set('floor', String(params.floor));
  if (params.roomId) query.set('roomId', params.roomId);
  if (params.tenantId) query.set('tenantId', params.tenantId);
  if (params.leaseId) query.set('leaseId', params.leaseId);
  if (params.utilityName) query.set('utilityName', params.utilityName);
  if (params.leaseStatus) query.set('leaseStatus', params.leaseStatus);
  return query;
}

export const reportsService = {
  getOverview(params: ReportFilterInput = {}): Promise<ReportsOverview> {
    const qs = serializeReportFilters(params).toString();
    return apiRequest<ReportsOverview>(`/reports/overview${qs ? `?${qs}` : ''}`);
  },

  exportDomainExcel(params: ExportDomainReportInput): Promise<GeneratedDocumentResult> {
    return apiRequest<GeneratedDocumentResult>('/reports/export-excel', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportDomainPdfHtml(params: ExportDomainReportInput): Promise<PdfTemplatePayload> {
    return apiRequest<PdfTemplatePayload>('/reports/export-pdf-html', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportLeaseAgreementWord(leaseId: string): Promise<GeneratedDocumentResult> {
    return apiRequest<GeneratedDocumentResult>('/reports/lease-agreement-word', {
      method: 'POST',
      body: JSON.stringify({ leaseId }),
    });
  },

  exportOverdueNoticeWord(leaseId: string): Promise<GeneratedDocumentResult> {
    return apiRequest<GeneratedDocumentResult>('/reports/overdue-notice-word', {
      method: 'POST',
      body: JSON.stringify({ leaseId }),
    });
  },

  exportSampleExcel(): Promise<GeneratedDocumentResult> {
    return apiRequest<GeneratedDocumentResult>('/reports/sample-excel', {
      method: 'POST',
    });
  },

  inspectSampleExcel(filePath: string): Promise<ExcelInspectionResult> {
    return apiRequest<ExcelInspectionResult>('/reports/sample-excel-inspect', {
      method: 'POST',
      body: JSON.stringify({ filePath }),
    });
  },

  exportSampleWord(): Promise<GeneratedDocumentResult> {
    return apiRequest<GeneratedDocumentResult>('/reports/sample-word', {
      method: 'POST',
    });
  },

  getSamplePdfHtml(): Promise<PdfTemplatePayload> {
    return apiRequest<PdfTemplatePayload>('/reports/sample-pdf-html', {
      method: 'POST',
    });
  },
};
