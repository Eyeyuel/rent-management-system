import AddIcon from '@mui/icons-material/Add';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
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
import type { AppLanguage, LeaseRecord, TenantRecord } from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import { terminateLeaseSchema } from '@rent/shared-validation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BatchSelectionBar,
  ConfirmDeleteDialog,
  ConfirmReasonDialog,
  DataTable,
  type DataTableColumn,
  ErrorState,
  ExportResultBanner,
  PageHeader,
  PrintLanguageMenuButton,
  StatusChip,
  useToast,
} from '../components/index.ts';
import { ChargeDetailsHost } from '../features/finance/ChargeDetailsHost.tsx';
import { PaymentDetailsHost } from '../features/finance/PaymentDetailsHost.tsx';
import { LeaseBillingDialog } from '../features/tenants/LeaseBillingDialog.tsx';
import { LeaseDetailsDrawer } from '../features/tenants/LeaseDetailsDrawer.tsx';
import { LeaseFormDialog } from '../features/tenants/LeaseFormDialog.tsx';
import { LeaseLitigationDialog } from '../features/tenants/LeaseLitigationDialog.tsx';
import { LeaseRenewDialog } from '../features/tenants/LeaseRenewDialog.tsx';
import { RecordDepositDialog } from '../features/tenants/RecordDepositDialog.tsx';
import { TenantDocumentsDialog } from '../features/tenants/TenantDocumentsDialog.tsx';
import { TenantFormDialog } from '../features/tenants/TenantFormDialog.tsx';
import { useInspectionDrawerStack } from '../hooks/useDrawerStack.ts';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import {
  invalidateFinanceGraph,
  invalidateLeasingGraph,
  queryKeys,
} from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import {
  type ExportedFileNotice,
  saveBatchExportedDocumentsViaDesktop,
  saveExportedDocumentViaDesktop,
} from '../utils/desktop-files.ts';

export function TenantsLeasesPage() {
  const { t } = useTranslation(['tenants', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const language = useAppStore((s) => s.language);
  const canTerminate = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<'tenants' | 'leases'>('tenants');
  const [tenantDialogOpen, setTenantDialogOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [docsTenant, setDocsTenant] = useState<TenantRecord | null>(null);
  const [leaseDialogOpen, setLeaseDialogOpen] = useState(false);
  const [preselectedTenant, setPreselectedTenant] = useState<TenantRecord | null>(null);
  const [billingTarget, setBillingTarget] = useState<LeaseRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<LeaseRecord | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<LeaseRecord | null>(null);
  const [litigationTarget, setLitigationTarget] = useState<LeaseRecord | null>(null);
  const [depositTarget, setDepositTarget] = useState<LeaseRecord | null>(null);
  const [deleteTenantTarget, setDeleteTenantTarget] = useState<TenantRecord | null>(null);
  const drawerStack = useInspectionDrawerStack();
  const [prevBuildingId, setPrevBuildingId] = useState(activeBuildingId);
  const [selectedLeaseIds, setSelectedLeaseIds] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [lastExport, setLastExport] = useState<ExportedFileNotice | null>(null);

  if (prevBuildingId !== activeBuildingId) {
    setPrevBuildingId(activeBuildingId);
    setSelectedLeaseIds(new Set());
  }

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

  const refreshLeasing = useCallback(async () => {
    await Promise.all([invalidateLeasingGraph(queryClient), invalidateFinanceGraph(queryClient)]);
  }, [queryClient]);

  const handleDeleteTenant = useCallback(
    async (tenant: TenantRecord) => {
      try {
        await tenantsLeasesService.archiveTenant(tenant.id);
        showToast(t('tenants:toasts.deletedTenant', { fullName: tenant.fullName }), 'success');
        await refreshLeasing();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('tenants:toasts.deleteTenantError'),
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
        const saved = await saveExportedDocumentViaDesktop(doc, 'word', showToast, {
          successMessage: t('tenants:toasts.savedWordAgreement', { fileName: doc.fileName }),
        });
        if (saved) {
          setLastExport({ ...saved, kind: 'word' });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('tenants:toasts.exportAgreementError'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  const handleBatchWordAgreements = useCallback(
    async (leaseIds: string[], lang: AppLanguage) => {
      if (leaseIds.length === 0) return;
      setBatchBusy(true);
      try {
        const result = await reportsService.exportBatchLeaseAgreementsWord(leaseIds, lang);
        const saved = await saveBatchExportedDocumentsViaDesktop(result.items, 'word', showToast, {
          batchFolderName: `Lease-Agreements_${new Date().toISOString().slice(0, 10)}`,
          successMessage: t('tenants:toasts.savedBatchWordAgreements', {
            count: result.items.length,
          }),
        });
        if (saved) {
          setLastExport(saved);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('tenants:toasts.exportAgreementError'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const tenantColumns = useMemo<Array<DataTableColumn<TenantRecord, unknown>>>(
    () => [
      {
        accessorKey: 'fullName',
        header: t('tenants:columns.tenantName'),
        cell: (i) => {
          const tenant = i.row.original;
          const secondaryParts = [
            tenant.amharicName,
            tenant.brandName,
            tenant.tinNumber ? `${t('tenants:columns.tinPrefix')} ${tenant.tinNumber}` : null,
          ].filter((part): part is string => Boolean(part));
          return (
            <Stack spacing={0.25} sx={{ maxWidth: 240 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                {tenant.fullName}
              </Typography>
              {secondaryParts.length > 0 ? (
                <Typography variant="caption" color="text.secondary" noWrap>
                  {secondaryParts.join(' · ')}
                </Typography>
              ) : null}
            </Stack>
          );
        },
      },
      {
        accessorKey: 'phone',
        header: t('tenants:columns.phone'),
        cell: (i) => {
          const tenant = i.row.original;
          return (
            <Stack spacing={0.25}>
              <Typography variant="body2">{tenant.phone}</Typography>
              {tenant.secondaryPhone ? (
                <Typography variant="caption" color="text.secondary">
                  {tenant.secondaryPhone}
                </Typography>
              ) : null}
            </Stack>
          );
        },
      },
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
                <Tooltip title={t('tenants:tooltips.deleteTenant')}>
                  <IconButton
                    size="small"
                    aria-label={t('tenants:tooltips.deleteTenant')}
                    onClick={() => setDeleteTenantTarget(tenant)}
                    sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                  >
                    <DeleteOutlineOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Stack>
          );
        },
      },
    ],
    [canTerminate, t],
  );

  const leaseColumns = useMemo<Array<DataTableColumn<LeaseRecord, unknown>>>(
    () => [
      {
        accessorKey: 'leaseNumber',
        header: t('tenants:columns.leaseNumber'),
        cell: (i) => {
          const lease = i.row.original;
          return (
            <Button
              size="small"
              variant="text"
              onClick={() => drawerStack.openRoot('lease', lease.id)}
              sx={{ px: 0.5, minWidth: 0, fontWeight: 600 }}
            >
              {lease.leaseNumber}
            </Button>
          );
        },
      },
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
        cell: (i) => {
          const dual = formatDualCalendarDate(i.getValue<string>(), language);
          return (
            <Stack spacing={0.25}>
              <Typography variant="body2">{dual.gc}</Typography>
              {dual.ec ? (
                <Typography variant="caption" color="text.secondary">
                  {dual.ec} EC
                </Typography>
              ) : null}
            </Stack>
          );
        },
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
              <Chip
                size="small"
                variant="outlined"
                color="primary"
                label={
                  lease.paymentFrequencyMonths <= 1
                    ? t('tenants:columns.cycleMonthly')
                    : t('tenants:columns.cycleEveryMonths', {
                        months: lease.paymentFrequencyMonths,
                      })
                }
                sx={{ alignSelf: 'flex-start' }}
              />
              {lease.renewals.length > 0 ? (
                <Typography variant="caption" color="text.secondary">
                  {t('tenants:columns.initialRentCaption', {
                    amount: formatMoney(lease.initialMonthlyRentCents),
                    count: lease.renewals.length,
                  })}
                </Typography>
              ) : null}
              {lease.vatEnabled ||
              lease.withholdingRateBps > 0 ||
              enabledUtilities > 0 ||
              lease.renewals.length > 0 ? (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
                  {lease.renewals.length > 0 ? (
                    <Chip
                      size="small"
                      label={t('tenants:columns.renewalsCount', { count: lease.renewals.length })}
                      color="secondary"
                      variant="outlined"
                    />
                  ) : null}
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
        cell: (i) => {
          const leaseRow = i.row.original;
          return (
            <Stack
              direction="row"
              spacing={0.5}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
              useFlexGap
            >
              <StatusChip status={leaseRow.status} />
              {leaseRow.isUnderLitigation ? (
                <Chip
                  size="small"
                  color="error"
                  variant="outlined"
                  label={t('tenants:drawer.underLitigationBadge')}
                />
              ) : null}
            </Stack>
          );
        },
      },
      {
        id: 'actions',
        header: t('tenants:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const lease = info.row.original;
          return (
            <Stack direction="row" spacing={0.5}>
              <Tooltip title={t('tenants:tooltips.viewLeaseHistory')}>
                <IconButton size="small" onClick={() => drawerStack.openRoot('lease', lease.id)}>
                  <HistoryOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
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
    [canTerminate, drawerStack, formatMoney, handleWordAgreement, language, t],
  );

  const selectedLeasesArray = useMemo(() => Array.from(selectedLeaseIds), [selectedLeaseIds]);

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
  const detailsLease = drawerStack.activeLeaseId
    ? (leases.find((item) => item.id === drawerStack.activeLeaseId) ?? null)
    : null;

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
              onClick={() => {
                setPreselectedTenant(null);
                setLeaseDialogOpen(true);
              }}
            >
              {t('tenants:newLease')}
            </Button>
          </>
        }
      />

      <ExportResultBanner file={lastExport} onDismiss={() => setLastExport(null)} />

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
        <Stack spacing={1.5}>
          {selectedLeasesArray.length > 0 ? (
            <BatchSelectionBar
              selectedLabel={t('tenants:batch.selectedLeasesCount', {
                count: selectedLeasesArray.length,
              })}
              clearLabel={t('tenants:batch.clearSelection')}
              busy={batchBusy}
              onClear={() => setSelectedLeaseIds(new Set())}
            >
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="contained"
                disabled={batchBusy}
                startIcon={<DescriptionOutlinedIcon fontSize="small" />}
                label={t('tenants:batch.exportWordAgreements')}
                onSelectLanguage={(lang) =>
                  void handleBatchWordAgreements(selectedLeasesArray, lang)
                }
              />
            </BatchSelectionBar>
          ) : null}
          <DataTable
            data={leases}
            columns={leaseColumns}
            selectable
            getRowId={(row) => row.id}
            selectedIds={selectedLeaseIds}
            onSelectionChange={setSelectedLeaseIds}
            loading={leasesQuery.isLoading}
            fetching={leasesQuery.isFetching}
            searchPlaceholder={t('tenants:searchLeases')}
            emptyTitle={t('tenants:noLeasesTitle')}
            emptyDescription={t('tenants:noLeasesDesc')}
          />
        </Stack>
      )}

      <TenantFormDialog
        open={tenantDialogOpen}
        editingTenant={editingTenant}
        buildingId={effectiveBuildingId}
        hasVacantRooms={vacantRooms.length > 0}
        onClose={() => {
          setTenantDialogOpen(false);
          setEditingTenant(null);
        }}
        onSaved={refreshLeasing}
        onSavedAndCreateLease={async (savedTenant) => {
          setPreselectedTenant(savedTenant);
          setLeaseDialogOpen(true);
          await refreshLeasing();
        }}
      />

      <TenantDocumentsDialog tenant={docsTenant} onClose={() => setDocsTenant(null)} />

      <LeaseFormDialog
        open={leaseDialogOpen}
        vacantRooms={vacantRooms}
        tenants={tenants}
        buildings={buildings}
        initialTenant={preselectedTenant}
        onClose={() => {
          setLeaseDialogOpen(false);
          setPreselectedTenant(null);
        }}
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

      <LeaseDetailsDrawer
        lease={detailsLease}
        canManage={canTerminate}
        onClose={drawerStack.closeAll}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onRenew={(target) => setRenewTarget(target)}
        onEditBilling={(target) => setBillingTarget(target)}
        onManageLitigation={(target) => setLitigationTarget(target)}
        onRecordDeposit={(target) => setDepositTarget(target)}
        onExportWord={(target) => void handleWordAgreement(target)}
        onInspectCharge={(ch) => drawerStack.pushTarget('charge', ch.id)}
        onInspectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
      />

      <ChargeDetailsHost
        chargeId={drawerStack.activeChargeId}
        canEdit={canTerminate}
        canReverse={canTerminate}
        onClose={drawerStack.closeAll}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshLeasing}
        onViewLease={(leaseId) => drawerStack.pushTarget('lease', leaseId)}
        onInspectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
      />

      <PaymentDetailsHost
        paymentId={drawerStack.activePaymentId}
        canReverse={canTerminate}
        onClose={drawerStack.closeAll}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshLeasing}
        onViewInvoice={(chargeId) => drawerStack.pushTarget('charge', chargeId)}
        onViewLease={(leaseId) => drawerStack.pushTarget('lease', leaseId)}
        onSelectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
      />

      <LeaseLitigationDialog
        lease={litigationTarget}
        onClose={() => setLitigationTarget(null)}
        onSaved={refreshLeasing}
      />

      <RecordDepositDialog
        lease={depositTarget}
        onClose={() => setDepositTarget(null)}
        onSaved={refreshLeasing}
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

      <ConfirmDeleteDialog
        open={Boolean(deleteTenantTarget)}
        title={t('tenants:deleteConfirm.title')}
        itemLabel={deleteTenantTarget?.fullName}
        description={t('tenants:deleteConfirm.description', {
          fullName: deleteTenantTarget?.fullName ?? '',
        })}
        onClose={() => setDeleteTenantTarget(null)}
        onConfirm={async () => {
          if (!deleteTenantTarget) return;
          await handleDeleteTenant(deleteTenantTarget);
        }}
      />
    </Stack>
  );
}
