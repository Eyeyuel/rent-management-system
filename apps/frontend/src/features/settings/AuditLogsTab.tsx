import type { AuditLogRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery } from '@tanstack/react-query';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, LoadingState } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { auditService } from '../../services/users-audit.service.ts';

export function AuditLogsTab() {
  const { t } = useTranslation(['settings', 'common']);
  const auditQuery = useQuery({
    queryKey: queryKeys.auditLogs,
    queryFn: () => auditService.listLogs({ page: 1, pageSize: 100 }),
  });

  const auditColumns = useMemo<Array<LegacyColumnDef<AuditLogRecord, unknown>>>(
    () => [
      {
        accessorKey: 'createdAt',
        header: t('settings:audit.columns.timestamp'),
        cell: (i) => formatDisplayDate(i.getValue<string>(), 'yyyy-MM-dd HH:mm:ss'),
      },
      { accessorKey: 'action', header: t('settings:audit.columns.action') },
      { accessorKey: 'entityType', header: t('settings:audit.columns.entity') },
      {
        accessorKey: 'performedByUsername',
        header: t('settings:audit.columns.user'),
        cell: (i) => i.getValue<string | null>() ?? t('settings:audit.systemActor'),
      },
      {
        accessorKey: 'metadata',
        header: t('settings:audit.columns.details'),
        cell: (i) => i.getValue<string | null>() ?? t('common:labels.notAvailable'),
      },
    ],
    [t],
  );

  if (auditQuery.isLoading) {
    return <LoadingState message={t('settings:audit.loading')} />;
  }

  return (
    <DataTable
      data={auditQuery.data?.items ?? []}
      columns={auditColumns}
      searchPlaceholder={t('settings:audit.searchPlaceholder')}
    />
  );
}
