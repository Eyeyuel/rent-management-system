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
import { formatDisplayDate } from '@rent/shared-utils';
import { reversePaymentSchema, voidExpenseSchema } from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import { financeService } from '../services/finance.service.ts';
import { invalidateFinanceGraph, queryKeys } from '../services/query-keys.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { printPdfViaDesktop } from '../utils/desktop-files.ts';

export function FinancePage() {
  const { t } = useTranslation(['finance', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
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
    queryKey: queryKeys.financeOverview(activeBuildingId),
    queryFn: () => financeService.getOverview(activeBuildingId || undefined),
  });
  const chargesQuery = useQuery({
    queryKey: queryKeys.financeCharges(activeBuildingId),
    queryFn: () =>
      financeService.listCharges({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
  });
  const paymentsQuery = useQuery({
    queryKey: queryKeys.financePayments(activeBuildingId),
    queryFn: () =>
      financeService.listPayments({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
  });
  const expensesQuery = useQuery({
    queryKey: queryKeys.financeExpenses(activeBuildingId),
    queryFn: () =>
      financeService.listExpenses({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
  });
  const leasesQuery = useQuery({
    queryKey: queryKeys.leases(activeBuildingId),
    queryFn: () =>
      tenantsLeasesService.listLeases({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
  });
  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const refreshFinance = useCallback(() => invalidateFinanceGraph(queryClient), [queryClient]);

  const handleGenerateCharges = async () => {
    try {
      const res = await financeService.generateCharges({
        periodMonth,
        buildingId: activeBuildingId || undefined,
      });
      showToast(
        t('finance:toasts.generatedCharges', {
          createdCount: res.createdCount,
          periodMonth,
          skippedCount: res.skippedCount,
        }),
        'success',
      );
      await refreshFinance();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('finance:toasts.generateChargesError'),
        'error',
      );
    }
  };

  const handlePrintReceipt = useCallback(
    async (entry: PaymentEntryRecord) => {
      try {
        const payload = await financeService.getReceiptHtml(entry.id);
        await printPdfViaDesktop(payload, showToast);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderReceipt'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  const chargeColumns = useMemo<Array<LegacyColumnDef<RentChargeRecord, unknown>>>(
    () => [
      { accessorKey: 'periodMonth', header: t('finance:columns.period') },
      { accessorKey: 'leaseNumber', header: t('finance:columns.leaseNumber') },
      { accessorKey: 'tenantName', header: t('finance:columns.tenant') },
      { accessorKey: 'roomNumber', header: t('finance:columns.room') },
      {
        accessorKey: 'amountCents',
        header: t('finance:columns.billed'),
        cell: (i) => formatMoney(i.getValue<number>()),
      },
      {
        accessorKey: 'outstandingCents',
        header: t('finance:columns.outstanding'),
        cell: (i) => formatMoney(i.getValue<number>()),
      },
      {
        accessorKey: 'status',
        header: t('finance:columns.status'),
        cell: (i) => <StatusChip status={i.getValue<ChargeStatus>()} />,
      },
      {
        id: 'pay',
        header: t('finance:columns.pay'),
        enableSorting: false,
        cell: (info) => {
          const ch = info.row.original;
          if (ch.status === 'PAID' || ch.status === 'VOID') return t('common:actions.settled');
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
              {t('common:actions.pay')}
            </Button>
          );
        },
      },
    ],
    [formatMoney, t],
  );

  const ledgerColumns = useMemo<Array<LegacyColumnDef<PaymentEntryRecord, unknown>>>(
    () => [
      { accessorKey: 'entryNumber', header: t('finance:columns.entryNumber') },
      {
        accessorKey: 'entryType',
        header: t('finance:columns.type'),
        cell: (i) => <StatusChip status={i.getValue<PaymentEntryRecord['entryType']>()} />,
      },
      { accessorKey: 'tenantName', header: t('finance:columns.tenant') },
      { accessorKey: 'leaseNumber', header: t('finance:columns.leaseNumber') },
      {
        accessorKey: 'paymentMethod',
        header: t('finance:columns.method'),
        cell: (i) => {
          const method = i.getValue<PaymentEntryRecord['paymentMethod']>();
          return t(`common:status.${method}`, method);
        },
      },
      {
        accessorKey: 'amountCents',
        header: t('finance:columns.amount'),
        cell: (i) => formatMoney(i.getValue<number>()),
      },
      {
        accessorKey: 'paidAt',
        header: t('finance:columns.date'),
        cell: (i) => formatDisplayDate(i.getValue<string>()),
      },
      {
        id: 'actions',
        header: t('finance:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const entry = info.row.original;
          return (
            <Stack direction="row" spacing={0.5}>
              <Tooltip title={t('finance:tooltips.printReceipt')}>
                <IconButton size="small" onClick={() => void handlePrintReceipt(entry)}>
                  <PrintOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {canAdjust && entry.entryType === 'PAYMENT' && !entry.isReversed ? (
                <Tooltip title={t('finance:tooltips.postReversal')}>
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
    [canAdjust, formatMoney, handlePrintReceipt, t],
  );

  const expenseColumns = useMemo<Array<LegacyColumnDef<ExpenseRecord, unknown>>>(
    () => [
      { accessorKey: 'expenseNumber', header: t('finance:columns.refNumber') },
      { accessorKey: 'title', header: t('finance:columns.title') },
      { accessorKey: 'category', header: t('finance:columns.category') },
      {
        accessorKey: 'buildingName',
        header: t('finance:columns.building'),
        cell: (i) => i.getValue<string | null>() ?? t('common:labels.general'),
      },
      {
        accessorKey: 'amountCents',
        header: t('finance:columns.amount'),
        cell: (i) => formatMoney(i.getValue<number>()),
      },
      {
        accessorKey: 'expenseDate',
        header: t('finance:columns.date'),
        cell: (i) => formatDisplayDate(i.getValue<string>()),
      },
      {
        accessorKey: 'isVoided',
        header: t('finance:columns.status'),
        cell: (i) => <StatusChip status={i.getValue<boolean>() ? 'VOIDED' : 'POSTED'} />,
      },
      ...(canAdjust
        ? [
            {
              id: 'actions',
              header: t('finance:columns.void'),
              enableSorting: false,
              cell: (info) =>
                info.row.original.isVoided ? (
                  t('common:labels.notAvailable')
                ) : (
                  <Tooltip title={t('finance:tooltips.voidExpense')}>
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
    [canAdjust, formatMoney, t],
  );

  if (overviewQuery.isLoading || chargesQuery.isLoading) {
    return <LoadingState message={t('finance:loading')} />;
  }
  if (overviewQuery.isError) {
    return (
      <ErrorState
        title={t('finance:loadError')}
        message={
          overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : t('common:states.somethingWentWrong')
        }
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
        title={t('finance:title')}
        subtitle={t('finance:subtitle')}
        actions={
          <>
            <TextField
              size="small"
              type="month"
              label={t('finance:billingMonth')}
              value={periodMonth}
              onChange={(e) => setPeriodMonth(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button variant="outlined" onClick={() => void handleGenerateCharges()}>
              {t('finance:generateCharges')}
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
              {t('finance:recordPayment')}
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              startIcon={<AddIcon />}
              onClick={() => setExpenseDialogOpen(true)}
            >
              {t('finance:recordExpense')}
            </Button>
            {canAdjust ? (
              <Button
                variant="outlined"
                disabled={leases.length === 0}
                onClick={() => setAdjustmentDialogOpen(true)}
              >
                {t('finance:postAdjustment')}
              </Button>
            ) : null}
          </>
        }
      />

      {overview ? <FinanceKpiStrip overview={overview} /> : null}

      <Tabs value={tab} onChange={(_e, next: 'charges' | 'ledger' | 'expenses') => setTab(next)}>
        <Tab
          value="charges"
          label={t('finance:tabs.charges', { count: chargesQuery.data?.total ?? 0 })}
        />
        <Tab
          value="ledger"
          label={t('finance:tabs.ledger', { count: paymentsQuery.data?.total ?? 0 })}
        />
        <Tab
          value="expenses"
          label={t('finance:tabs.expenses', { count: expensesQuery.data?.total ?? 0 })}
        />
      </Tabs>

      {tab === 'charges' ? (
        <DataTable
          data={chargesQuery.data?.items ?? []}
          columns={chargeColumns}
          searchPlaceholder={t('finance:searchCharges')}
        />
      ) : tab === 'ledger' ? (
        <DataTable
          data={paymentsQuery.data?.items ?? []}
          columns={ledgerColumns}
          searchPlaceholder={t('finance:searchLedger')}
        />
      ) : (
        <DataTable
          data={expensesQuery.data?.items ?? []}
          columns={expenseColumns}
          searchPlaceholder={t('finance:searchExpenses')}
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
        defaultBuildingId={activeBuildingId ?? ''}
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
        title={t('finance:reverse.title', { entryNumber: reverseTarget?.entryNumber ?? '' })}
        description={t('finance:reverse.description', {
          amount: reverseTarget ? formatMoney(reverseTarget.amountCents) : '',
        })}
        confirmLabel={t('finance:reverse.confirmLabel')}
        reasonLabel={t('finance:reverse.reasonLabel')}
        schema={reversePaymentSchema}
        onClose={() => setReverseTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!reverseTarget) return;
          try {
            await financeService.reversePayment(reverseTarget.id, { reason });
            showToast(
              t('finance:toasts.reversedEntry', { entryNumber: reverseTarget.entryNumber }),
              'success',
            );
            setReverseTarget(null);
            await refreshFinance();
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : t('finance:toasts.reverseError'),
              'error',
            );
          }
        }}
      />

      <ConfirmReasonDialog
        open={Boolean(voidTarget)}
        title={t('finance:voidExpense.title', { expenseNumber: voidTarget?.expenseNumber ?? '' })}
        confirmLabel={t('finance:voidExpense.confirmLabel')}
        reasonLabel={t('finance:voidExpense.reasonLabel')}
        schema={voidExpenseSchema}
        onClose={() => setVoidTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!voidTarget) return;
          try {
            await financeService.voidExpense(voidTarget.id, { reason });
            showToast(
              t('finance:toasts.voidedExpense', { expenseNumber: voidTarget.expenseNumber }),
              'success',
            );
            setVoidTarget(null);
            await refreshFinance();
          } catch (err) {
            showToast(err instanceof Error ? err.message : t('finance:toasts.voidError'), 'error');
          }
        }}
      />
    </Stack>
  );
}
