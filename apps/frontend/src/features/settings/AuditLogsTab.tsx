import type { AuditLogRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery } from '@tanstack/react-query';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useMemo } from 'react';
import { DataTable, LoadingState } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { auditService } from '../../services/users-audit.service.ts';

export function AuditLogsTab() {
  const auditQuery = useQuery({
    queryKey: queryKeys.auditLogs,
    queryFn: () => auditService.listLogs({ page: 1, pageSize: 100 }),
  });

  const auditColumns = useMemo<Array<LegacyColumnDef<AuditLogRecord, unknown>>>(
    () => [
      {
        accessorKey: 'createdAt',
        header: 'Timestamp',
        cell: (i) => formatDisplayDate(i.getValue<string>(), 'yyyy-MM-dd HH:mm:ss'),
      },
      { accessorKey: 'action', header: 'Action' },
      { accessorKey: 'entityType', header: 'Entity' },
      {
        accessorKey: 'performedByUsername',
        header: 'User',
        cell: (i) => i.getValue<string | null>() ?? 'System',
      },
      {
        accessorKey: 'metadata',
        header: 'Details',
        cell: (i) => i.getValue<string | null>() ?? '—',
      },
    ],
    [],
  );

  if (auditQuery.isLoading) {
    return <LoadingState message="Loading immutable audit history..." />;
  }

  return (
    <DataTable
      data={auditQuery.data?.items ?? []}
      columns={auditColumns}
      searchPlaceholder="Search audit actions or entity IDs..."
    />
  );
}
