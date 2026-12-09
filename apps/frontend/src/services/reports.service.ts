import type {
  AppLanguage,
  BatchGeneratedDocumentsResult,
  DetailedAccrualReport,
  ExcelInspectionResult,
  GeneratedDocumentResult,
  ManagementReportsOverview,
  PdfTemplatePayload,
  ReportsOverview,
} from '@rent/shared-types';
import type {
  DetailedAccrualFilterInput,
  ExportDomainReportInput,
  ExportManagementReportInput,
  ManagementReportFilterInput,
  ReportFilterInput,
} from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

function serializeReportFilters(params: Partial<ReportFilterInput>): URLSearchParams {
  const query = new URLSearchParams();
  if (params.allTime) {
    query.set('allTime', 'true');
  } else {
    if (params.month) query.set('month', params.month);
    if (params.fromMonth) query.set('fromMonth', params.fromMonth);
    if (params.toMonth) query.set('toMonth', params.toMonth);
  }
  if (params.buildingId) query.set('buildingId', params.buildingId);
  if (params.floor !== undefined) query.set('floor', String(params.floor));
  if (params.roomId) query.set('roomId', params.roomId);
  if (params.tenantId) query.set('tenantId', params.tenantId);
  if (params.leaseId) query.set('leaseId', params.leaseId);
  if (params.utilityName) query.set('utilityName', params.utilityName);
  if (params.leaseStatus) query.set('leaseStatus', params.leaseStatus);
  return query;
}

function serializeManagementFilters(params: Partial<ManagementReportFilterInput>): URLSearchParams {
  const query = new URLSearchParams();
  if (params.buildingId) query.set('buildingId', params.buildingId);
  if (params.asOfDate) query.set('asOfDate', params.asOfDate);
  if (params.fromDate) query.set('fromDate', params.fromDate);
  if (params.toDate) query.set('toDate', params.toDate);
  if (params.expectedMonth) query.set('expectedMonth', params.expectedMonth);
  if (params.bankName) query.set('bankName', params.bankName);
  if (params.uncollectedStatus && params.uncollectedStatus !== 'all') {
    query.set('uncollectedStatus', params.uncollectedStatus);
  }
  if (params.expectedStatus && params.expectedStatus !== 'all') {
    query.set('expectedStatus', params.expectedStatus);
  }
  return query;
}

function serializeDetailedAccrualFilters(
  params: Partial<DetailedAccrualFilterInput>,
): URLSearchParams {
  const query = new URLSearchParams();
  if (params.asOfDate) query.set('asOfDate', params.asOfDate);
  if (params.buildingId) query.set('buildingId', params.buildingId);
  if (params.floor !== undefined) query.set('floor', String(params.floor));
  if (params.litigationScope) query.set('litigationScope', params.litigationScope);
  if (params.minDaysOverdue !== undefined) {
    query.set('minDaysOverdue', String(params.minDaysOverdue));
  }
  if (params.includeServiceChargeInAccrual !== undefined) {
    query.set('includeServiceChargeInAccrual', String(params.includeServiceChargeInAccrual));
  }
  if (params.capAccrualAtUnpaidTotal !== undefined) {
    query.set('capAccrualAtUnpaidTotal', String(params.capAccrualAtUnpaidTotal));
  }
  if (params.calendarMode) query.set('calendarMode', params.calendarMode);
  if (params.sortBy) query.set('sortBy', params.sortBy);
  return query;
}

export const reportsService = {
  getOverview(params: Partial<ReportFilterInput> = {}): Promise<ReportsOverview> {
    const qs = serializeReportFilters(params).toString();
    return apiRequest<ReportsOverview>(`/reports/overview${qs ? `?${qs}` : ''}`);
  },

  exportDomainExcel(
    params: Omit<ExportDomainReportInput, 'allTime'> & { allTime?: boolean },
    lang?: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/export-excel${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportDomainPdfHtml(
    params: Omit<ExportDomainReportInput, 'allTime'> & { allTime?: boolean },
    lang?: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/reports/export-pdf-html${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  getManagementReports(
    params: Partial<ManagementReportFilterInput> = {},
  ): Promise<ManagementReportsOverview> {
    const qs = serializeManagementFilters(params).toString();
    return apiRequest<ManagementReportsOverview>(`/reports/management${qs ? `?${qs}` : ''}`);
  },

  exportManagementExcel(
    params: ExportManagementReportInput,
    lang?: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/management/export-excel${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportManagementWord(
    params: ExportManagementReportInput,
    lang?: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/management/export-word${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportManagementPdfHtml(
    params: ExportManagementReportInput,
    lang?: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/reports/management/export-pdf-html${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  getDetailedAccrual(
    params: Partial<DetailedAccrualFilterInput> = {},
  ): Promise<DetailedAccrualReport> {
    const qs = serializeDetailedAccrualFilters(params).toString();
    return apiRequest<DetailedAccrualReport>(`/reports/detailed-accrual${qs ? `?${qs}` : ''}`);
  },

  exportDetailedAccrualExcel(
    params: Partial<DetailedAccrualFilterInput>,
    lang?: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/detailed-accrual/export-excel${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportDetailedAccrualWord(
    params: Partial<DetailedAccrualFilterInput>,
    lang?: AppLanguage,
  ): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/detailed-accrual/export-word${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportDetailedAccrualPdfHtml(
    params: Partial<DetailedAccrualFilterInput>,
    lang?: AppLanguage,
  ): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/reports/detailed-accrual/export-pdf-html${qs}`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  exportLeaseAgreementWord(leaseId: string, lang?: AppLanguage): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/lease-agreement-word${qs}`, {
      method: 'POST',
      body: JSON.stringify({ leaseId }),
    });
  },

  exportBatchLeaseAgreementsWord(
    leaseIds: string[],
    lang?: AppLanguage,
  ): Promise<BatchGeneratedDocumentsResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<BatchGeneratedDocumentsResult>(`/reports/lease-agreement-word/batch${qs}`, {
      method: 'POST',
      body: JSON.stringify({ leaseIds }),
    });
  },

  exportOverdueNoticeWord(leaseId: string, lang?: AppLanguage): Promise<GeneratedDocumentResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<GeneratedDocumentResult>(`/reports/overdue-notice-word${qs}`, {
      method: 'POST',
      body: JSON.stringify({ leaseId }),
    });
  },

  exportBatchOverdueNoticesWord(
    leaseIds: string[],
    lang?: AppLanguage,
  ): Promise<BatchGeneratedDocumentsResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<BatchGeneratedDocumentsResult>(`/reports/overdue-notice-word/batch${qs}`, {
      method: 'POST',
      body: JSON.stringify({ leaseIds }),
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
