import AddIcon from '@mui/icons-material/Add';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import UndoIcon from '@mui/icons-material/Undo';
import { Button, IconButton, Stack, Tab, Tabs, TextField, Tooltip } from '@mui/material';
import type {
  ChargeStatus,
  ExpenseRecord,
  PaymentEntryRecord,
  RentChargeRecord,
} from '@rent/shared-types';
import { formatCents, formatDisplayDate } from '@rent/shared-utils';
import { reversePaymentSchema, voidExpenseSchema } from '@rent/shared-validation';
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
import { FinanceKpiStrip } from '../features/finance/FinanceKpiStrip.tsx';
import { PostAdjustmentDialog } from '../features/finance/PostAdjustmentDialog.tsx';
import { RecordExpenseDialog } from '../features/finance/RecordExpenseDialog.tsx';
import {
  type PaymentDialogPreset,
  RecordPaymentDialog,
} from '../features/finance/RecordPaymentDialog.tsx';
import { buildingsService } from '../services/buildings.service.ts';
import { financeService } from '../services/finance.service.ts';
import { invalidateFinanceGraph, queryKeys } from '../services/query-keys.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { printPdfViaDesktop } from '../utils/desktop-files.ts';

export function FinancePage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const canAdjust = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<'charges' | 'ledger' | 'expenses'>('charges');
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(null);
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<PaymentEntryRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<ExpenseRecord | null>(null);

  const overviewQuery = useQuery({
    queryKey: queryKeys.financeOverview,
    queryFn: () => financeService.getOverview(),
  });
  const chargesQuery = useQuery({
    queryKey: queryKeys.financeCharges,
    queryFn: () => financeService.listCharges({ page: 1, pageSize: 200 }),
  });
  const paymentsQuery = useQuery({
    queryKey: queryKeys.financePayments,
    queryFn: () => financeService.listPayments({ page: 1, pageSize: 200 }),
  });
  const expensesQuery = useQuery({
    queryKey: queryKeys.financeExpenses,
    queryFn: () => financeService.listExpenses({ page: 1, pageSize: 200 }),
  });
  const leasesQuery = useQuery({
    queryKey: queryKeys.leases,
    queryFn: () => tenantsLeasesService.listLeases({ page: 1, pageSize: 200 }),
  });
  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const refreshFinance = useCallback(() => invalidateFinanceGraph(queryClient), [queryClient]);

  const handleGenerateCharges = async () => {
    try {
      const res = await financeService.generateCharges({ periodMonth });
      showToast(
        `Generated ${res.createdCount} charges for ${periodMonth} (${res.skippedCount} skipped)`,
        'success',
      );
      await refreshFinance();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate charges', 'error');
    }
  };

  const handlePrintReceipt = useCallback(
    async (entry: PaymentEntryRecord) => {
      try {
        const payload = await financeService.getReceiptHtml(entry.id);
        await printPdfViaDesktop(payload, showToast);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to render receipt', 'error');
      }
    },
    [showToast],
  );

  const chargeColumns = useMemo<Array<LegacyColumnDef<RentChargeRecord, unknown>>>(
    () => [
      { accessorKey: 'periodMonth', header: 'Period' },
      { accessorKey: 'leaseNumber', header: 'Lease #' },
      { accessorKey: 'tenantName', header: 'Tenant' },
      { accessorKey: 'roomNumber', header: 'Room' },
      {
        accessorKey: 'amountCents',
        header: 'Billed',
        cell: (i) => formatCents(i.getValue<number>()),
      },
      {
        accessorKey: 'outstandingCents',
        header: 'Outstanding',
        cell: (i) => formatCents(i.getValue<number>()),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: (i) => <StatusChip status={i.getValue<ChargeStatus>()} />,
      },
      {
        id: 'pay',
        header: 'Pay',
        enableSorting: false,
        cell: (info) => {
          const ch = info.row.original;
          if (ch.status === 'PAID' || ch.status === 'VOID') return 'Settled';
          return (
            <Button
              size="small"
              startIcon={<ReceiptLongOutlinedIcon />}
              onClick={() => {
                setPaymentPreset({
                  leaseId: ch.leaseId,
                  chargeId: ch.id,
                  amount: ch.outstandingCents / 100,
                });
                setPaymentDialogOpen(true);
              }}
            >
              Pay
            </Button>
          );
        },
      },
    ],
    [],
  );

  const ledgerColumns = useMemo<Array<LegacyColumnDef<PaymentEntryRecord, unknown>>>(
    () => [
      { accessorKey: 'entryNumber', header: 'Entry #' },
      {
        accessorKey: 'entryType',
        header: 'Type',
        cell: (i) => <StatusChip status={i.getValue<PaymentEntryRecord['entryType']>()} />,
      },
      { accessorKey: 'tenantName', header: 'Tenant' },
      { accessorKey: 'leaseNumber', header: 'Lease #' },
      { accessorKey: 'paymentMethod', header: 'Method' },
      {
        accessorKey: 'amountCents',
        header: 'Amount',
        cell: (i) => formatCents(i.getValue<number>()),
      },
      {
        accessorKey: 'paidAt',
        header: 'Date',
        cell: (i) => formatDisplayDate(i.getValue<string>()),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: (info) => {
          const entry = info.row.original;
          return (
            <Stack direction="row" spacing={0.5}>
              <Tooltip title="Print PDF Receipt">
                <IconButton size="small" onClick={() => void handlePrintReceipt(entry)}>
                  <PrintOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {canAdjust && entry.entryType === 'PAYMENT' && !entry.isReversed ? (
                <Tooltip title="Post Reversal (Append-Only)">
                  <IconButton size="small" color="error" onClick={() => setReverseTarget(entry)}>
                    <UndoIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Stack>
          );
        },
      },
    ],
    [canAdjust, handlePrintReceipt],
  );

  const expenseColumns = useMemo<Array<LegacyColumnDef<ExpenseRecord, unknown>>>(
    () => [
      { accessorKey: 'expenseNumber', header: 'Ref #' },
      { accessorKey: 'title', header: 'Title' },
      { accessorKey: 'category', header: 'Category' },
      {
        accessorKey: 'buildingName',
        header: 'Building',
        cell: (i) => i.getValue<string | null>() ?? 'General',
      },
      {
        accessorKey: 'amountCents',
        header: 'Amount',
        cell: (i) => formatCents(i.getValue<number>()),
      },
      {
        accessorKey: 'expenseDate',
        header: 'Date',
        cell: (i) => formatDisplayDate(i.getValue<string>()),
      },
      {
        accessorKey: 'isVoided',
        header: 'Status',
        cell: (i) => <StatusChip status={i.getValue<boolean>() ? 'VOIDED' : 'POSTED'} />,
      },
      ...(canAdjust
        ? [
            {
              id: 'actions',
              header: 'Void',
              enableSorting: false,
              cell: (info) =>
                info.row.original.isVoided ? (
                  '—'
                ) : (
                  <Tooltip title="Void expense">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setVoidTarget(info.row.original)}
                    >
                      <BlockOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                ),
            } satisfies LegacyColumnDef<ExpenseRecord, unknown>,
          ]
        : []),
    ],
    [canAdjust],
  );

  if (overviewQuery.isLoading || chargesQuery.isLoading) {
    return <LoadingState message="Loading financial ledger..." />;
  }
  if (overviewQuery.isError) {
    return (
      <ErrorState
        title="Unable to load financial data"
        message={overviewQuery.error instanceof Error ? overviewQuery.error.message : 'Error'}
        onRetry={() => void overviewQuery.refetch()}
      />
    );
  }

  const overview = overviewQuery.data;
  const leases = leasesQuery.data?.items ?? [];
  const buildings = buildingsQuery.data ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Payments & Financial Ledger"
        subtitle="Monthly rent billing, append-only payment & reversal ledger, PDF receipts, and operating expenses."
        actions={
          <>
            <TextField
              size="small"
              type="month"
              label="Billing Month"
              value={periodMonth}
              onChange={(e) => setPeriodMonth(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button variant="outlined" onClick={() => void handleGenerateCharges()}>
              Generate Charges
            </Button>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              disabled={leases.length === 0}
              onClick={() => {
                setPaymentPreset(null);
                setPaymentDialogOpen(true);
              }}
            >
              Record Payment
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<AddIcon />}
              onClick={() => setExpenseDialogOpen(true)}
            >
              Record Expense
            </Button>
            {canAdjust ? (
              <Button
                variant="outlined"
                disabled={leases.length === 0}
                onClick={() => setAdjustmentDialogOpen(true)}
              >
                Post Adjustment
              </Button>
            ) : null}
          </>
        }
      />

      {overview ? <FinanceKpiStrip overview={overview} /> : null}

      <Tabs value={tab} onChange={(_e, next: 'charges' | 'ledger' | 'expenses') => setTab(next)}>
        <Tab value="charges" label={`Rent Charges (${chargesQuery.data?.total ?? 0})`} />
        <Tab value="ledger" label={`Ledger Entries (${paymentsQuery.data?.total ?? 0})`} />
        <Tab value="expenses" label={`Expenses (${expensesQuery.data?.total ?? 0})`} />
      </Tabs>

      {tab === 'charges' ? (
        <DataTable
          data={chargesQuery.data?.items ?? []}
          columns={chargeColumns}
          searchPlaceholder="Search charges by lease, period, or tenant..."
        />
      ) : tab === 'ledger' ? (
        <DataTable
          data={paymentsQuery.data?.items ?? []}
          columns={ledgerColumns}
          searchPlaceholder="Search ledger by entry #, reference, or tenant..."
        />
      ) : (
        <DataTable
          data={expensesQuery.data?.items ?? []}
          columns={expenseColumns}
          searchPlaceholder="Search expenses by title, category, or vendor..."
        />
      )}

      <RecordPaymentDialog
        open={paymentDialogOpen}
        leases={leases}
        initialPreset={paymentPreset}
        onClose={() => {
          setPaymentDialogOpen(false);
          setPaymentPreset(null);
        }}
        onSaved={refreshFinance}
      />

      <RecordExpenseDialog
        open={expenseDialogOpen}
        buildings={buildings}
        onClose={() => setExpenseDialogOpen(false)}
        onSaved={refreshFinance}
      />

      <PostAdjustmentDialog
        open={adjustmentDialogOpen}
        leases={leases}
        onClose={() => setAdjustmentDialogOpen(false)}
        onSaved={refreshFinance}
      />

      <ConfirmReasonDialog
        open={Boolean(reverseTarget)}
        title={`Reverse Entry ${reverseTarget?.entryNumber ?? ''}`}
        description={`Historical payments are immutable. This creates an offsetting negative ledger reversal entry for ${reverseTarget ? formatCents(reverseTarget.amountCents) : ''}.`}
        confirmLabel="Append Reversal Entry"
        reasonLabel="Reversal Reason"
        schema={reversePaymentSchema}
        onClose={() => setReverseTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!reverseTarget) return;
          try {
            await financeService.reversePayment(reverseTarget.id, { reason });
            showToast(`Posted reversal for ${reverseTarget.entryNumber}`, 'success');
            setReverseTarget(null);
            await refreshFinance();
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Unable to post reversal', 'error');
          }
        }}
      />

      <ConfirmReasonDialog
        open={Boolean(voidTarget)}
        title={`Void Expense ${voidTarget?.expenseNumber ?? ''}`}
        confirmLabel="Void Expense"
        reasonLabel="Void Reason"
        schema={voidExpenseSchema}
        onClose={() => setVoidTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!voidTarget) return;
          try {
            await financeService.voidExpense(voidTarget.id, { reason });
            showToast(`Voided ${voidTarget.expenseNumber}`, 'success');
            setVoidTarget(null);
            await refreshFinance();
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Unable to void expense', 'error');
          }
        }}
      />
    </Stack>
  );
}
