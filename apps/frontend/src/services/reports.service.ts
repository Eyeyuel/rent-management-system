import type {
  ExcelInspectionResult,
  GeneratedDocumentResult,
  PdfTemplatePayload,
  ReportsOverview,
} from '@rent/shared-types';
import type { ReportKind } from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

export const reportsService = {
  getOverview(params: { month?: string; buildingId?: string } = {}): Promise<ReportsOverview> {
    const query = new URLSearchParams();
    if (params.month) query.set('month', params.month);
    if (params.buildingId) query.set('buildingId', params.buildingId);
    const qs = query.toString();
    return apiRequest<ReportsOverview>(`/reports/overview${qs ? `?${qs}` : ''}`);
  },

  exportDomainExcel(params: {
    kind: ReportKind;
    month?: string;
    buildingId?: string;
  }): Promise<GeneratedDocumentResult> {
    return apiRequest<GeneratedDocumentResult>('/reports/export-excel', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportDomainPdfHtml(params: {
    kind: ReportKind;
    month?: string;
    buildingId?: string;
  }): Promise<PdfTemplatePayload> {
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
