import type {
  ExpenseRecord,
  FinanceOverview,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
} from '@rent/shared-types';
import type {
  CreateAdjustmentInput,
  CreateExpenseInput,
  GenerateChargesInput,
  RecordPaymentInput,
  ReversePaymentInput,
  VoidExpenseInput,
} from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

export const financeService = {
  getOverview(buildingId?: string): Promise<FinanceOverview> {
    const qs = buildingId ? `?buildingId=${encodeURIComponent(buildingId)}` : '';
    return apiRequest<FinanceOverview>(`/finance/overview${qs}`);
  },

  listCharges(
    params: {
      page?: number;
      pageSize?: number;
      leaseId?: string;
      buildingId?: string;
      search?: string;
    } = {},
  ): Promise<PaginatedResult<RentChargeRecord>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.leaseId) query.set('leaseId', params.leaseId);
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<PaginatedResult<RentChargeRecord>>(`/finance/charges${qs ? `?${qs}` : ''}`);
  },

  generateCharges(
    input: GenerateChargesInput,
  ): Promise<{ createdCount: number; skippedCount: number }> {
    return apiRequest<{ createdCount: number; skippedCount: number }>('/finance/charges/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  listPayments(
    params: {
      page?: number;
      pageSize?: number;
      leaseId?: string;
      buildingId?: string;
      search?: string;
    } = {},
  ): Promise<PaginatedResult<PaymentEntryRecord>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.leaseId) query.set('leaseId', params.leaseId);
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<PaginatedResult<PaymentEntryRecord>>(
      `/finance/payments${qs ? `?${qs}` : ''}`,
    );
  },

  recordPayment(input: RecordPaymentInput): Promise<PaymentEntryRecord> {
    return apiRequest<PaymentEntryRecord>('/finance/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  reversePayment(id: string, input: ReversePaymentInput): Promise<PaymentEntryRecord> {
    return apiRequest<PaymentEntryRecord>(`/finance/payments/${id}/reverse`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  createAdjustment(input: CreateAdjustmentInput): Promise<PaymentEntryRecord> {
    return apiRequest<PaymentEntryRecord>('/finance/adjustments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getReceiptHtml(id: string): Promise<PdfTemplatePayload> {
    return apiRequest<PdfTemplatePayload>(`/finance/payments/${id}/receipt-html`);
  },

  listExpenses(
    params: {
      page?: number;
      pageSize?: number;
      buildingId?: string;
      search?: string;
    } = {},
  ): Promise<PaginatedResult<ExpenseRecord>> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<PaginatedResult<ExpenseRecord>>(`/finance/expenses${qs ? `?${qs}` : ''}`);
  },

  createExpense(input: CreateExpenseInput): Promise<ExpenseRecord> {
    return apiRequest<ExpenseRecord>('/finance/expenses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  voidExpense(id: string, input: VoidExpenseInput): Promise<ExpenseRecord> {
    return apiRequest<ExpenseRecord>(`/finance/expenses/${id}/void`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
