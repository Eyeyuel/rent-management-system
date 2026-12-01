import type { RoomStatus } from '@rent/shared-types';
import type { QueryClient } from '@tanstack/react-query';

export const queryKeys = {
  authSetupStatus: ['auth-setup-status'] as const,
  systemHealth: ['system-health'] as const,
  buildings: ['buildings'] as const,
  rooms: (buildingId?: string, status?: RoomStatus | '') =>
    ['rooms', buildingId ?? '', status ?? ''] as const,
  vacantRooms: ['vacant-rooms'] as const,
  tenants: ['tenants'] as const,
  tenantDocuments: (tenantId?: string) => ['tenant-documents', tenantId] as const,
  leases: ['leases'] as const,
  financeOverview: ['finance-overview'] as const,
  financeCharges: ['finance-charges'] as const,
  financePayments: ['finance-payments'] as const,
  financeExpenses: ['finance-expenses'] as const,
  reportsOverview: (month: string, buildingId?: string) =>
    ['reports-overview', month, buildingId ?? ''] as const,
  backups: ['backups'] as const,
  users: ['users'] as const,
  auditLogs: ['audit-logs'] as const,
  notifications: ['notifications'] as const,
};

export async function invalidatePropertyGraph(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.buildings }),
    queryClient.invalidateQueries({ queryKey: ['rooms'] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.vacantRooms }),
  ]);
}

export async function invalidateLeasingGraph(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.tenants }),
    queryClient.invalidateQueries({ queryKey: queryKeys.leases }),
    invalidatePropertyGraph(queryClient),
  ]);
}

export async function invalidateFinanceGraph(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.financeOverview }),
    queryClient.invalidateQueries({ queryKey: queryKeys.financeCharges }),
    queryClient.invalidateQueries({ queryKey: queryKeys.financePayments }),
    queryClient.invalidateQueries({ queryKey: queryKeys.financeExpenses }),
    queryClient.invalidateQueries({ queryKey: queryKeys.leases }),
  ]);
}
