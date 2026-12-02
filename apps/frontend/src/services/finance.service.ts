import type {
  ExpenseRecord,
  FinanceOverview,
  MonthlyBillingPreviewLeaseRow,
  OverdueChargePromptRecord,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
} from '@rent/shared-types';
import type {
  ApplyLateFeeInput,
  CreateAdjustmentInput,
  CreateChargeLineItemInput,
  CreateExpenseInput,
  GenerateChargesInput,
  RecordPaymentInput,
  ReversePaymentInput,
  SkipLateFeeInput,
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

  previewCharges(
    periodMonth: string,
    buildingId?: string,
  ): Promise<MonthlyBillingPreviewLeaseRow[]> {
    const query = new URLSearchParams({ periodMonth });
    if (buildingId) query.set('buildingId', buildingId);
    return apiRequest<MonthlyBillingPreviewLeaseRow[]>(
      `/finance/charges/preview?${query.toString()}`,
    );
  },

  generateCharges(
    input: GenerateChargesInput,
  ): Promise<{ createdCount: number; skippedCount: number }> {
    return apiRequest<{ createdCount: number; skippedCount: number }>('/finance/charges/generate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  addChargeLineItem(chargeId: string, input: CreateChargeLineItemInput): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/line-items`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  removeChargeLineItem(chargeId: string, itemId: string): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/line-items/${itemId}`, {
      method: 'DELETE',
    });
  },

  listOverduePrompts(buildingId?: string): Promise<OverdueChargePromptRecord[]> {
    const qs = buildingId ? `?buildingId=${encodeURIComponent(buildingId)}` : '';
    return apiRequest<OverdueChargePromptRecord[]>(`/finance/overdue-prompts${qs}`);
  },

  applyLateFee(chargeId: string, input: ApplyLateFeeInput): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/late-fee`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  skipLateFee(chargeId: string, input: SkipLateFeeInput = {}): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/late-fee/skip`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getInvoiceHtml(chargeId: string): Promise<PdfTemplatePayload> {
    return apiRequest<PdfTemplatePayload>(`/finance/charges/${chargeId}/invoice-html`);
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
