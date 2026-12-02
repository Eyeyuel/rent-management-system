import type { AuditLogRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { auditService } from '../../services/users-audit.service.ts';

export function AuditLogsTab() {
  const { t } = useTranslation(['settings', 'common']);
  const auditQuery = useQuery({
    queryKey: queryKeys.auditLogs,
    queryFn: () => auditService.listLogs({ page: 1, pageSize: 100 }),
    placeholderData: keepPreviousData,
  });

  const auditColumns = useMemo<Array<DataTableColumn<AuditLogRecord, unknown>>>(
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
        truncate: true,
        maxWidth: 280,
        cell: (i) => i.getValue<string | null>() ?? t('common:labels.notAvailable'),
      },
    ],
    [t],
  );

  return (
    <DataTable
      data={auditQuery.data?.items ?? []}
      columns={auditColumns}
      loading={auditQuery.isLoading}
      fetching={auditQuery.isFetching}
      minBodyHeight={300}
      searchPlaceholder={t('settings:audit.searchPlaceholder')}
    />
  );
}
