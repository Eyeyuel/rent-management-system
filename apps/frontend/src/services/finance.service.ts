import type {
  AppLanguage,
  BatchNoticeContext,
  BatchPdfPayloadsResult,
  ChargeFilterBucket,
  ChargeSortKey,
  ChargeStatus,
  ExpenseListResult,
  ExpenseRecord,
  ExpenseSortKey,
  ExpenseStatusFilter,
  FinanceOverview,
  LedgerEntryType,
  PaymentEntryListResult,
  PaymentEntryRecord,
  PaymentMethod,
  PaymentSortKey,
  PdfTemplatePayload,
  RentChargeListResult,
  RentChargeRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import type {
  CreateAdjustmentInput,
  CreateChargeLineItemInput,
  CreateExpenseInput,
  RecordDepositInput,
  RecordPaymentInput,
  ReversePaymentInput,
  UpdateChargeLineItemInput,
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
      bucket?: ChargeFilterBucket;
      status?: ChargeStatus;
      dueSoonDays?: number;
      periodMonth?: string;
      dueFrom?: string;
      dueTo?: string;
      sortBy?: ChargeSortKey;
    } = {},
  ): Promise<RentChargeListResult> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.leaseId) query.set('leaseId', params.leaseId);
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    if (params.bucket) query.set('bucket', params.bucket);
    if (params.status) query.set('status', params.status);
    if (params.dueSoonDays !== undefined) query.set('dueSoonDays', String(params.dueSoonDays));
    if (params.periodMonth) query.set('periodMonth', params.periodMonth);
    if (params.dueFrom) query.set('dueFrom', params.dueFrom);
    if (params.dueTo) query.set('dueTo', params.dueTo);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    const qs = query.toString();
    return apiRequest<RentChargeListResult>(`/finance/charges${qs ? `?${qs}` : ''}`);
  },

  getBatchInvoicesHtml(
    chargeIds: string[],
    lang?: AppLanguage,
    context?: BatchNoticeContext,
  ): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/finance/charges/batch-invoice-html${qs}`, {
      method: 'POST',
      body: JSON.stringify(context ? { chargeIds, context } : { chargeIds }),
    });
  },

  getBatchInvoiceItems(chargeIds: string[], lang?: AppLanguage): Promise<BatchPdfPayloadsResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<BatchPdfPayloadsResult>(`/finance/charges/batch-invoice-items${qs}`, {
      method: 'POST',
      body: JSON.stringify({ chargeIds }),
    });
  },

  getBatchReceiptsHtml(paymentIds: string[], lang?: AppLanguage): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/finance/payments/batch-receipt-html${qs}`, {
      method: 'POST',
      body: JSON.stringify({ paymentIds }),
    });
  },

  getBatchReceiptItems(paymentIds: string[], lang?: AppLanguage): Promise<BatchPdfPayloadsResult> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<BatchPdfPayloadsResult>(`/finance/payments/batch-receipt-items${qs}`, {
      method: 'POST',
      body: JSON.stringify({ paymentIds }),
    });
  },

  getCharge(id: string): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${id}`);
  },

  addChargeLineItem(chargeId: string, input: CreateChargeLineItemInput): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/line-items`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateChargeLineItem(
    chargeId: string,
    itemId: string,
    input: UpdateChargeLineItemInput,
  ): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/line-items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  removeChargeLineItem(chargeId: string, itemId: string): Promise<RentChargeRecord> {
    return apiRequest<RentChargeRecord>(`/finance/charges/${chargeId}/line-items/${itemId}`, {
      method: 'DELETE',
    });
  },

  listUpcomingReminders(buildingId?: string, days = 10): Promise<UpcomingPaymentReminderRecord[]> {
    const query = new URLSearchParams({ days: String(days) });
    if (buildingId) query.set('buildingId', buildingId);
    return apiRequest<UpcomingPaymentReminderRecord[]>(
      `/finance/upcoming-reminders?${query.toString()}`,
    );
  },

  getInvoiceHtml(chargeId: string, lang?: AppLanguage): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/finance/charges/${chargeId}/invoice-html${qs}`);
  },

  getPayment(id: string): Promise<PaymentEntryRecord> {
    return apiRequest<PaymentEntryRecord>(`/finance/payments/${id}`);
  },

  listPayments(
    params: {
      page?: number;
      pageSize?: number;
      leaseId?: string;
      chargeId?: string;
      buildingId?: string;
      search?: string;
      entryType?: LedgerEntryType;
      paymentMethod?: PaymentMethod;
      dateFrom?: string;
      dateTo?: string;
      sortBy?: PaymentSortKey;
    } = {},
  ): Promise<PaymentEntryListResult> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.leaseId) query.set('leaseId', params.leaseId);
    if (params.chargeId) query.set('chargeId', params.chargeId);
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    if (params.entryType) query.set('entryType', params.entryType);
    if (params.paymentMethod) query.set('paymentMethod', params.paymentMethod);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    const qs = query.toString();
    return apiRequest<PaymentEntryListResult>(`/finance/payments${qs ? `?${qs}` : ''}`);
  },

  recordPayment(input: RecordPaymentInput): Promise<PaymentEntryRecord> {
    return apiRequest<PaymentEntryRecord>('/finance/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  recordDeposit(input: RecordDepositInput): Promise<PaymentEntryRecord> {
    return apiRequest<PaymentEntryRecord>('/finance/deposits', {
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

  getReceiptHtml(id: string, lang?: AppLanguage): Promise<PdfTemplatePayload> {
    const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
    return apiRequest<PdfTemplatePayload>(`/finance/payments/${id}/receipt-html${qs}`);
  },

  listExpenses(
    params: {
      page?: number;
      pageSize?: number;
      buildingId?: string;
      search?: string;
      category?: string;
      status?: ExpenseStatusFilter;
      dateFrom?: string;
      dateTo?: string;
      sortBy?: ExpenseSortKey;
    } = {},
  ): Promise<ExpenseListResult> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.buildingId) query.set('buildingId', params.buildingId);
    if (params.search) query.set('search', params.search);
    if (params.category) query.set('category', params.category);
    if (params.status) query.set('status', params.status);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    const qs = query.toString();
    return apiRequest<ExpenseListResult>(`/finance/expenses${qs ? `?${qs}` : ''}`);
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
