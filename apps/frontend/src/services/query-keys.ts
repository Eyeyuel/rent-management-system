import type { RoomStatus } from '@rent/shared-types';
import type {
  DetailedAccrualFilterInput,
  ManagementReportFilterInput,
  ReportFilterInput,
} from '@rent/shared-validation';
import type { QueryClient } from '@tanstack/react-query';

export const queryKeys = {
  authSetupStatus: ['auth-setup-status'] as const,
  systemHealth: ['system-health'] as const,
  buildings: ['buildings'] as const,
  buildingDashboard: (buildingId?: string | null) =>
    ['building-dashboard', buildingId ?? ''] as const,
  buildingUtilities: (buildingId?: string | null) =>
    ['building-utilities', buildingId ?? ''] as const,
  rooms: (buildingId?: string, status?: RoomStatus | '') =>
    ['rooms', buildingId ?? '', status ?? ''] as const,
  vacantRooms: (buildingId?: string | null) => ['vacant-rooms', buildingId ?? ''] as const,
  tenants: (buildingId?: string | null) => ['tenants', buildingId ?? ''] as const,
  tenantDocuments: (tenantId?: string) => ['tenant-documents', tenantId] as const,
  leases: (buildingId?: string | null) => ['leases', buildingId ?? ''] as const,
  leaseById: (id?: string | null) => ['lease-by-id', id ?? ''] as const,
  financeOverview: (buildingId?: string | null) => ['finance-overview', buildingId ?? ''] as const,
  financeCharges: (buildingId?: string | null, paramsKey = '') =>
    ['finance-charges', buildingId ?? '', paramsKey] as const,
  chargeById: (id?: string | null) => ['finance-charge-by-id', id ?? ''] as const,
  upcomingReminders: (buildingId?: string | null, days = 10) =>
    ['upcoming-reminders', buildingId ?? '', days] as const,
  financePayments: (buildingId?: string | null, paramsKey = '') =>
    ['finance-payments', buildingId ?? '', paramsKey] as const,
  paymentById: (id?: string | null) => ['finance-payment-by-id', id ?? ''] as const,
  financeExpenses: (buildingId?: string | null, paramsKey = '') =>
    ['finance-expenses', buildingId ?? '', paramsKey] as const,
  reportsOverview: (filters: Partial<ReportFilterInput>) =>
    [
      'reports-overview',
      filters.allTime ? '1' : '0',
      filters.allTime ? '' : (filters.fromMonth ?? filters.month ?? ''),
      filters.allTime ? '' : (filters.toMonth ?? filters.month ?? ''),
      filters.buildingId ?? '',
      filters.floor ?? '',
      filters.roomId ?? '',
      filters.tenantId ?? '',
      filters.leaseId ?? '',
      filters.utilityName ?? '',
      filters.leaseStatus ?? '',
    ] as const,
  managementReports: (filters: ManagementReportFilterInput) =>
    [
      'reports',
      'management',
      filters.buildingId ?? '',
      filters.asOfDate ?? '',
      filters.fromDate ?? '',
      filters.toDate ?? '',
      filters.expectedMonth ?? '',
      filters.bankName ?? '',
      filters.uncollectedStatus ?? 'all',
      filters.expectedStatus ?? 'all',
    ] as const,
  detailedAccrual: (filters: DetailedAccrualFilterInput) =>
    [
      'reports',
      'detailed-accrual',
      filters.asOfDate ?? '',
      filters.buildingId ?? '',
      filters.floor !== undefined ? String(filters.floor) : '',
      filters.litigationScope ?? 'all',
      filters.minDaysOverdue !== undefined ? String(filters.minDaysOverdue) : '0',
      String(Boolean(filters.includeServiceChargeInAccrual)),
      String(filters.capAccrualAtUnpaidTotal ?? true),
      filters.calendarMode ?? 'ec',
      filters.sortBy ?? 'daysOverdueDesc',
    ] as const,
  backups: ['backups'] as const,
  users: ['users'] as const,
  auditLogs: ['audit-logs'] as const,
  notifications: ['notifications'] as const,
};

export async function invalidatePropertyGraph(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.buildings }),
    queryClient.invalidateQueries({ queryKey: ['building-dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['building-utilities'] }),
    queryClient.invalidateQueries({ queryKey: ['rooms'] }),
    queryClient.invalidateQueries({ queryKey: ['vacant-rooms'] }),
  ]);
}

export async function invalidateLeasingGraph(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['tenants'] }),
    queryClient.invalidateQueries({ queryKey: ['leases'] }),
    queryClient.invalidateQueries({ queryKey: ['lease-by-id'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-charge-by-id'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-payment-by-id'] }),
    queryClient.invalidateQueries({ queryKey: ['upcoming-reminders'] }),
    queryClient.invalidateQueries({ queryKey: ['reports', 'management'] }),
    queryClient.invalidateQueries({ queryKey: ['reports', 'detailed-accrual'] }),
    invalidatePropertyGraph(queryClient),
  ]);
}

export async function invalidateFinanceGraph(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['finance-overview'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-charges'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-charge-by-id'] }),
    queryClient.invalidateQueries({ queryKey: ['monthly-billing-preview'] }),
    queryClient.invalidateQueries({ queryKey: ['upcoming-reminders'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-payments'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-payment-by-id'] }),
    queryClient.invalidateQueries({ queryKey: ['finance-expenses'] }),
    queryClient.invalidateQueries({ queryKey: ['leases'] }),
    queryClient.invalidateQueries({ queryKey: ['lease-by-id'] }),
    queryClient.invalidateQueries({ queryKey: ['building-dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['reports-overview'] }),
    queryClient.invalidateQueries({ queryKey: ['reports', 'management'] }),
    queryClient.invalidateQueries({ queryKey: ['reports', 'detailed-accrual'] }),
  ]);
}
