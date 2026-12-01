import AddIcon from '@mui/icons-material/Add';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import { Button, IconButton, Stack, Tab, Tabs, Tooltip } from '@mui/material';
import type { LeaseRecord, LeaseStatus, TenantRecord } from '@rent/shared-types';
import { formatCents, formatDisplayDate } from '@rent/shared-utils';
import { terminateLeaseSchema } from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useCallback, useMemo, useState } from 'react';
import {
  ConfirmReasonDialog,
  DataTable,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusChip,
  useToast,
} from '../components/index.ts';
import { LeaseFormDialog } from '../features/tenants/LeaseFormDialog.tsx';
import { LeaseRenewDialog } from '../features/tenants/LeaseRenewDialog.tsx';
import { TenantDocumentsDialog } from '../features/tenants/TenantDocumentsDialog.tsx';
import { TenantFormDialog } from '../features/tenants/TenantFormDialog.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { invalidateLeasingGraph, queryKeys } from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { openLocalPathViaDesktop } from '../utils/desktop-files.ts';

export function TenantsLeasesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const canTerminate = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<'tenants' | 'leases'>('tenants');
  const [tenantDialogOpen, setTenantDialogOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [docsTenant, setDocsTenant] = useState<TenantRecord | null>(null);
  const [leaseDialogOpen, setLeaseDialogOpen] = useState(false);
  const [renewTarget, setRenewTarget] = useState<LeaseRecord | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<LeaseRecord | null>(null);

  const tenantsQuery = useQuery({
    queryKey: queryKeys.tenants,
    queryFn: () => tenantsLeasesService.listTenants({ page: 1, pageSize: 200 }),
  });

  const leasesQuery = useQuery({
    queryKey: queryKeys.leases,
    queryFn: () => tenantsLeasesService.listLeases({ page: 1, pageSize: 200 }),
  });

  const vacantRoomsQuery = useQuery({
    queryKey: queryKeys.vacantRooms,
    queryFn: () => buildingsService.listRooms({ page: 1, pageSize: 200, status: 'VACANT' }),
  });

  const refreshLeasing = useCallback(() => invalidateLeasingGraph(queryClient), [queryClient]);

  const handleArchiveTenant = useCallback(
    async (tenant: TenantRecord) => {
      try {
        await tenantsLeasesService.archiveTenant(tenant.id);
        showToast(`Archived tenant ${tenant.fullName}`, 'success');
        await refreshLeasing();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to archive tenant', 'error');
      }
    },
    [refreshLeasing, showToast],
  );

  const handleWordAgreement = useCallback(
    async (lease: LeaseRecord) => {
      try {
        const doc = await reportsService.exportLeaseAgreementWord(lease.id);
        showToast(`Saved Word agreement: ${doc.fileName}`, 'success');
        await openLocalPathViaDesktop(doc.filePath, showToast);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to export agreement', 'error');
      }
    },
    [showToast],
  );

  const tenantColumns = useMemo<Array<LegacyColumnDef<TenantRecord, unknown>>>(
    () => [
      { accessorKey: 'fullName', header: 'Tenant Name' },
      { accessorKey: 'phone', header: 'Phone' },
      { accessorKey: 'email', header: 'Email', cell: (i) => i.getValue<string | null>() ?? '—' },
      {
        accessorKey: 'idNumber',
        header: 'ID / Passport',
        cell: (i) => i.getValue<string | null>() ?? '—',
      },
      { accessorKey: 'activeLeaseCount', header: 'Active Leases' },
      { accessorKey: 'documentCount', header: 'Attachments' },
      {
        id: 'actions',
        header: 'Actions',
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
                Files ({tenant.documentCount})
              </Button>
              <Tooltip title="Edit tenant">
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
                <Tooltip title="Archive tenant">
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
    [canTerminate, handleArchiveTenant],
  );

  const leaseColumns = useMemo<Array<LegacyColumnDef<LeaseRecord, unknown>>>(
    () => [
      { accessorKey: 'leaseNumber', header: 'Lease #' },
      { accessorKey: 'buildingName', header: 'Building' },
      { accessorKey: 'roomNumber', header: 'Room' },
      { accessorKey: 'tenantName', header: 'Tenant' },
      {
        accessorKey: 'endDate',
        header: 'Ends',
        cell: (i) => formatDisplayDate(i.getValue<string>()),
      },
      {
        accessorKey: 'monthlyRentCents',
        header: 'Monthly Rent',
        cell: (i) => formatCents(i.getValue<number>()),
      },
      {
        accessorKey: 'balanceCents',
        header: 'Balance',
        cell: (i) => formatCents(i.getValue<number>()),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: (i) => <StatusChip status={i.getValue<LeaseStatus>()} />,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: (info) => {
          const lease = info.row.original;
          return (
            <Stack direction="row" spacing={0.5}>
              <Tooltip title="Export Word Lease Agreement">
                <IconButton size="small" onClick={() => void handleWordAgreement(lease)}>
                  <DescriptionOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {lease.status === 'ACTIVE' ? (
                <>
                  <Tooltip title="Renew lease">
                    <IconButton size="small" onClick={() => setRenewTarget(lease)}>
                      <EventRepeatIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {canTerminate ? (
                    <Tooltip title="Terminate lease">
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
    [canTerminate, handleWordAgreement],
  );

  if (tenantsQuery.isLoading || leasesQuery.isLoading) {
    return <LoadingState message="Loading tenants and rental leases..." />;
  }
  if (tenantsQuery.isError) {
    return (
      <ErrorState
        title="Failed loading tenants"
        message={tenantsQuery.error instanceof Error ? tenantsQuery.error.message : 'Error'}
        onRetry={() => void tenantsQuery.refetch()}
      />
    );
  }

  const tenants = tenantsQuery.data?.items ?? [];
  const leases = leasesQuery.data?.items ?? [];
  const vacantRooms = vacantRoomsQuery.data?.items ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Tenants & Leases"
        subtitle="Manage tenant profiles, local document attachments, active contracts, renewals, and Word agreements."
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingTenant(null);
                setTenantDialogOpen(true);
              }}
            >
              New Tenant
            </Button>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              disabled={vacantRooms.length === 0 || tenants.length === 0}
              onClick={() => setLeaseDialogOpen(true)}
            >
              New Lease
            </Button>
          </>
        }
      />

      <Tabs value={tab} onChange={(_e, next: 'tenants' | 'leases') => setTab(next)}>
        <Tab value="tenants" label={`Tenants (${tenants.length})`} />
        <Tab value="leases" label={`Leases (${leases.length})`} />
      </Tabs>

      {tab === 'tenants' ? (
        <DataTable
          data={tenants}
          columns={tenantColumns}
          searchPlaceholder="Search tenants by name, phone, or ID..."
          emptyTitle="No tenants registered"
          emptyDescription="Register a tenant profile before creating a rental lease."
        />
      ) : (
        <DataTable
          data={leases}
          columns={leaseColumns}
          searchPlaceholder="Search leases by code, tenant, or room..."
          emptyTitle="No leases yet"
          emptyDescription="Select a tenant and a vacant room to activate the first rental lease."
        />
      )}

      <TenantFormDialog
        open={tenantDialogOpen}
        editingTenant={editingTenant}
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
        onClose={() => setLeaseDialogOpen(false)}
        onSaved={refreshLeasing}
      />

      <LeaseRenewDialog
        lease={renewTarget}
        onClose={() => setRenewTarget(null)}
        onRenewed={refreshLeasing}
      />

      <ConfirmReasonDialog
        open={Boolean(terminateTarget)}
        title={`Terminate Lease ${terminateTarget?.leaseNumber ?? ''}`}
        description={`Terminating sets the lease to TERMINATED and returns Room ${terminateTarget?.roomNumber ?? ''} to VACANT while preserving all historical financial entries.`}
        confirmLabel="Terminate Lease"
        reasonLabel="Termination Reason"
        schema={terminateLeaseSchema}
        onClose={() => setTerminateTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!terminateTarget) return;
          try {
            await tenantsLeasesService.terminateLease(terminateTarget.id, { reason });
            showToast(`Terminated ${terminateTarget.leaseNumber} and freed room`, 'success');
            setTerminateTarget(null);
            await refreshLeasing();
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Unable to terminate lease', 'error');
          }
        }}
      />
    </Stack>
  );
}
