import AddIcon from '@mui/icons-material/Add';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import {
  Alert,
  Button,
  Chip,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import type { LeaseRecord, LeaseStatus, TenantRecord } from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { terminateLeaseSchema } from '@rent/shared-validation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ConfirmReasonDialog,
  DataTable,
  type DataTableColumn,
  ErrorState,
  PageHeader,
  StatusChip,
  useToast,
} from '../components/index.ts';
import { LeaseBillingDialog } from '../features/tenants/LeaseBillingDialog.tsx';
import { LeaseFormDialog } from '../features/tenants/LeaseFormDialog.tsx';
import { LeaseRenewDialog } from '../features/tenants/LeaseRenewDialog.tsx';
import { TenantDocumentsDialog } from '../features/tenants/TenantDocumentsDialog.tsx';
import { TenantFormDialog } from '../features/tenants/TenantFormDialog.tsx';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import { invalidateLeasingGraph, queryKeys } from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { openLocalPathViaDesktop } from '../utils/desktop-files.ts';

export function TenantsLeasesPage() {
  const { t } = useTranslation(['tenants', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const canTerminate = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<'tenants' | 'leases'>('tenants');
  const [tenantDialogOpen, setTenantDialogOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [docsTenant, setDocsTenant] = useState<TenantRecord | null>(null);
  const [leaseDialogOpen, setLeaseDialogOpen] = useState(false);
  const [billingTarget, setBillingTarget] = useState<LeaseRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<LeaseRecord | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<LeaseRecord | null>(null);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const tenantsQuery = useQuery({
    queryKey: queryKeys.tenants(activeBuildingId),
    queryFn: () =>
      tenantsLeasesService.listTenants({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const leasesQuery = useQuery({
    queryKey: queryKeys.leases(activeBuildingId),
    queryFn: () =>
      tenantsLeasesService.listLeases({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const vacantRoomsQuery = useQuery({
    queryKey: queryKeys.vacantRooms(activeBuildingId),
    queryFn: () =>
      buildingsService.listRooms({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
        status: 'VACANT',
      }),
    placeholderData: keepPreviousData,
  });

  const refreshLeasing = useCallback(() => invalidateLeasingGraph(queryClient), [queryClient]);

  const handleArchiveTenant = useCallback(
    async (tenant: TenantRecord) => {
      try {
        await tenantsLeasesService.archiveTenant(tenant.id);
        showToast(t('tenants:toasts.archivedTenant', { fullName: tenant.fullName }), 'success');
        await refreshLeasing();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('tenants:toasts.archiveTenantError'),
          'error',
        );
      }
    },
    [refreshLeasing, showToast, t],
  );

  const handleWordAgreement = useCallback(
    async (lease: LeaseRecord) => {
      try {
        const doc = await reportsService.exportLeaseAgreementWord(lease.id);
        showToast(t('tenants:toasts.savedWordAgreement', { fileName: doc.fileName }), 'success');
        await openLocalPathViaDesktop(doc.filePath, showToast);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('tenants:toasts.exportAgreementError'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  const tenantColumns = useMemo<Array<DataTableColumn<TenantRecord, unknown>>>(
    () => [
      {
        accessorKey: 'fullName',
        header: t('tenants:columns.tenantName'),
        truncate: true,
        maxWidth: 190,
      },
      { accessorKey: 'phone', header: t('tenants:columns.phone') },
      {
        accessorKey: 'email',
        header: t('tenants:columns.email'),
        truncate: true,
        maxWidth: 180,
        cell: (i) => i.getValue<string | null>() ?? t('common:labels.notAvailable'),
      },
      {
        accessorKey: 'idNumber',
        header: t('tenants:columns.idNumber'),
        truncate: true,
        maxWidth: 140,
        cell: (i) => i.getValue<string | null>() ?? t('common:labels.notAvailable'),
      },
      { accessorKey: 'activeLeaseCount', header: t('tenants:columns.activeLeases') },
      { accessorKey: 'documentCount', header: t('tenants:columns.attachments') },
      {
        id: 'actions',
        header: t('tenants:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const tenant = info.row.original;
          return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <Button
                size="small"
                startIcon={<AttachFileIcon />}
                onClick={() => setDocsTenant(tenant)}
              >
                {t('tenants:columns.filesButton', { count: tenant.documentCount })}
              </Button>
              <Tooltip title={t('tenants:tooltips.editTenant')}>
                <IconButton
                  size="small"
                  onClick={() => {
                    setEditingTenant(tenant);
                    setTenantDialogOpen(true);
                  }}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {canTerminate ? (
                <Tooltip title={t('tenants:tooltips.archiveTenant')}>
                  <IconButton size="small" onClick={() => void handleArchiveTenant(tenant)}>
                    <ArchiveOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Stack>
          );
        },
      },
    ],
    [canTerminate, handleArchiveTenant, t],
  );

  const leaseColumns = useMemo<Array<DataTableColumn<LeaseRecord, unknown>>>(
    () => [
      { accessorKey: 'leaseNumber', header: t('tenants:columns.leaseNumber') },
      {
        accessorKey: 'buildingName',
        header: t('tenants:columns.building'),
        truncate: true,
        maxWidth: 150,
      },
      { accessorKey: 'roomNumber', header: t('tenants:columns.room') },
      {
        accessorKey: 'tenantName',
        header: t('tenants:columns.tenant'),
        truncate: true,
        maxWidth: 170,
      },
      {
        accessorKey: 'endDate',
        header: t('tenants:columns.ends'),
        cell: (i) => formatDisplayDate(i.getValue<string>()),
      },
      {
        accessorKey: 'monthlyRentCents',
        header: t('tenants:columns.monthlyRent'),
        cell: (i) => {
          const lease = i.row.original;
          const enabledUtilities = lease.utilities.filter((u) => u.isEnabled).length;
          return (
            <Stack spacing={0.5}>
              <Typography variant="body2">{formatMoney(i.getValue<number>())}</Typography>
              {lease.vatEnabled || lease.withholdingRateBps > 0 || enabledUtilities > 0 ? (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
                  {lease.vatEnabled ? (
                    <Chip size="small" label={t('tenants:columns.taxBadge')} variant="outlined" />
                  ) : null}
                  {lease.withholdingRateBps > 0 ? (
                    <Chip
                      size="small"
                      label={t('tenants:columns.withholdingBadge', {
                        rate: lease.withholdingRateBps / 100,
                      })}
                      variant="outlined"
                    />
                  ) : null}
                  {enabledUtilities > 0 ? (
                    <Chip
                      size="small"
                      label={t('tenants:columns.utilitiesCount', { count: enabledUtilities })}
                      color="info"
                      variant="outlined"
                    />
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
          );
        },
      },
      {
        accessorKey: 'balanceCents',
        header: t('tenants:columns.balance'),
        cell: (i) => formatMoney(i.getValue<number>()),
      },
      {
        accessorKey: 'status',
        header: t('tenants:columns.status'),
        cell: (i) => <StatusChip status={i.getValue<LeaseStatus>()} />,
      },
      {
        id: 'actions',
        header: t('tenants:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const lease = info.row.original;
          return (
            <Stack direction="row" spacing={0.5}>
              <Tooltip title={t('tenants:tooltips.exportWordAgreement')}>
                <IconButton size="small" onClick={() => void handleWordAgreement(lease)}>
                  <DescriptionOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {lease.status === 'ACTIVE' ? (
                <>
                  {canTerminate ? (
                    <Tooltip title={t('tenants:tooltips.billingSettings')}>
                      <IconButton size="small" onClick={() => setBillingTarget(lease)}>
                        <TuneOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  ) : null}
                  <Tooltip title={t('tenants:tooltips.renewLease')}>
                    <IconButton size="small" onClick={() => setRenewTarget(lease)}>
                      <EventRepeatIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {canTerminate ? (
                    <Tooltip title={t('tenants:tooltips.terminateLease')}>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => setTerminateTarget(lease)}
                      >
                        <StopCircleOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  ) : null}
                </>
              ) : null}
            </Stack>
          );
        },
      },
    ],
    [canTerminate, formatMoney, handleWordAgreement, t],
  );

  if (tenantsQuery.isError) {
    return (
      <ErrorState
        title={t('tenants:loadError')}
        message={
          tenantsQuery.error instanceof Error
            ? tenantsQuery.error.message
            : t('common:states.somethingWentWrong')
        }
        onRetry={() => void tenantsQuery.refetch()}
      />
    );
  }

  const buildings = buildingsQuery.data ?? [];
  const activeBuilding = buildings.find((b) => b.id === activeBuildingId) ?? buildings[0] ?? null;
  const requiresRoomFirst = Boolean(activeBuilding && activeBuilding.roomCount === 0);
  const effectiveBuildingId = activeBuildingId || activeBuilding?.id || '';
  const tenants = tenantsQuery.data?.items ?? [];
  const leases = leasesQuery.data?.items ?? [];
  const vacantRooms = vacantRoomsQuery.data?.items ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('tenants:title')}
        subtitle={t('tenants:subtitle')}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              disabled={requiresRoomFirst}
              onClick={() => {
                setEditingTenant(null);
                setTenantDialogOpen(true);
              }}
            >
              {t('tenants:newTenant')}
            </Button>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              disabled={vacantRooms.length === 0 || tenants.length === 0}
              onClick={() => setLeaseDialogOpen(true)}
            >
              {t('tenants:newLease')}
            </Button>
          </>
        }
      />

      {requiresRoomFirst ? (
        <Alert severity="info" variant="outlined">
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('tenants:needRoomTitle')}
          </Typography>
          <Typography variant="body2">{t('tenants:needRoomDesc')}</Typography>
        </Alert>
      ) : null}

      <Tabs value={tab} onChange={(_e, next: 'tenants' | 'leases') => setTab(next)}>
        <Tab value="tenants" label={t('tenants:tabs.tenants', { count: tenants.length })} />
        <Tab value="leases" label={t('tenants:tabs.leases', { count: leases.length })} />
      </Tabs>

      {tab === 'tenants' ? (
        <DataTable
          data={tenants}
          columns={tenantColumns}
          loading={tenantsQuery.isLoading}
          fetching={tenantsQuery.isFetching}
          searchPlaceholder={t('tenants:searchTenants')}
          emptyTitle={t('tenants:noTenantsTitle')}
          emptyDescription={t('tenants:noTenantsDesc')}
        />
      ) : (
        <DataTable
          data={leases}
          columns={leaseColumns}
          loading={leasesQuery.isLoading}
          fetching={leasesQuery.isFetching}
          searchPlaceholder={t('tenants:searchLeases')}
          emptyTitle={t('tenants:noLeasesTitle')}
          emptyDescription={t('tenants:noLeasesDesc')}
        />
      )}

      <TenantFormDialog
        open={tenantDialogOpen}
        editingTenant={editingTenant}
        buildingId={effectiveBuildingId}
        onClose={() => {
          setTenantDialogOpen(false);
          setEditingTenant(null);
        }}
        onSaved={refreshLeasing}
      />

      <TenantDocumentsDialog tenant={docsTenant} onClose={() => setDocsTenant(null)} />

      <LeaseFormDialog
        open={leaseDialogOpen}
        vacantRooms={vacantRooms}
        tenants={tenants}
        buildings={buildings}
        onClose={() => setLeaseDialogOpen(false)}
        onSaved={refreshLeasing}
      />

      <LeaseBillingDialog
        lease={billingTarget}
        onClose={() => setBillingTarget(null)}
        onSaved={refreshLeasing}
      />

      <LeaseRenewDialog
        lease={renewTarget}
        onClose={() => setRenewTarget(null)}
        onRenewed={refreshLeasing}
      />

      <ConfirmReasonDialog
        open={Boolean(terminateTarget)}
        title={t('tenants:terminate.title', { leaseNumber: terminateTarget?.leaseNumber ?? '' })}
        description={t('tenants:terminate.description', {
          roomNumber: terminateTarget?.roomNumber ?? '',
        })}
        confirmLabel={t('tenants:terminate.confirmLabel')}
        reasonLabel={t('tenants:terminate.reasonLabel')}
        schema={terminateLeaseSchema}
        onClose={() => setTerminateTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!terminateTarget) return;
          try {
            await tenantsLeasesService.terminateLease(terminateTarget.id, { reason });
            showToast(
              t('tenants:toasts.terminatedLease', { leaseNumber: terminateTarget.leaseNumber }),
              'success',
            );
            setTerminateTarget(null);
            await refreshLeasing();
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : t('tenants:toasts.terminateLeaseError'),
              'error',
            );
          }
        }}
      />
    </Stack>
  );
}
