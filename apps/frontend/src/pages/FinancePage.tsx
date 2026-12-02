import AddIcon from '@mui/icons-material/Add';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import UndoIcon from '@mui/icons-material/Undo';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import {
  Alert,
  Button,
  Chip,
  IconButton,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
} from '@mui/material';
import type {
  ChargeStatus,
  ExpenseRecord,
  OverdueChargePromptRecord,
  PaymentEntryRecord,
  RentChargeRecord,
} from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import { reversePaymentSchema, voidExpenseSchema } from '@rent/shared-validation';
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
import { ChargeDetailsDrawer } from '../features/finance/ChargeDetailsDrawer.tsx';
import { FinanceKpiStrip } from '../features/finance/FinanceKpiStrip.tsx';
import { GenerateChargesDialog } from '../features/finance/GenerateChargesDialog.tsx';
import { LateFeeDecisionDialog } from '../features/finance/LateFeeDecisionDialog.tsx';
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
  const { t } = useTranslation(['finance', 'dashboard', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const canAdjust = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [tab, setTab] = useState<'charges' | 'ledger' | 'expenses'>('charges');
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [selectedChargeId, setSelectedChargeId] = useState<string | null>(null);
  const [lateFeePrompt, setLateFeePrompt] = useState<OverdueChargePromptRecord | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(null);
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<PaymentEntryRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<ExpenseRecord | null>(null);

  const overviewQuery = useQuery({
    queryKey: queryKeys.financeOverview(activeBuildingId),
    queryFn: () => financeService.getOverview(activeBuildingId || undefined),
    placeholderData: keepPreviousData,
  });
  const chargesQuery = useQuery({
    queryKey: queryKeys.financeCharges(activeBuildingId),
    queryFn: () =>
      financeService.listCharges({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
    placeholderData: keepPreviousData,
  });
  const overduePromptsQuery = useQuery({
    queryKey: queryKeys.overduePrompts(activeBuildingId),
    queryFn: () => financeService.listOverduePrompts(activeBuildingId || undefined),
    enabled: canAdjust,
    placeholderData: keepPreviousData,
  });
  const paymentsQuery = useQuery({
    queryKey: queryKeys.financePayments(activeBuildingId),
    queryFn: () =>
      financeService.listPayments({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
      }),
    placeholderData: keepPreviousData,
  });
  const expensesQuery = useQuery({
    queryKey: queryKeys.financeExpenses(activeBuildingId),
    queryFn: () =>
      financeService.listExpenses({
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
  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const refreshFinance = useCallback(() => invalidateFinanceGraph(queryClient), [queryClient]);

  const toOverduePrompt = useCallback(
    (ch: RentChargeRecord): OverdueChargePromptRecord => ({
      chargeId: ch.id,
      leaseId: ch.leaseId,
      leaseNumber: ch.leaseNumber,
      buildingId: activeBuildingId ?? '',
      buildingName: ch.buildingName,
      roomNumber: ch.roomNumber,
      tenantName: ch.tenantName,
      tenantPhone: '',
      periodMonth: ch.periodMonth,
      dueDate: ch.dueDate,
      daysOverdue: Math.max(
        1,
        Math.floor((Date.now() - new Date(ch.dueDate).getTime()) / 86_400_000),
      ),
      totalAmountCents: ch.amountCents,
      paidCents: ch.paidCents,
      outstandingCents: ch.outstandingCents,
      lateFeeCents: ch.lateFeeCents,
      lateFeeDecision: ch.lateFeeDecision,
    }),
    [activeBuildingId],
  );

  const handlePrintInvoice = useCallback(
    async (ch: RentChargeRecord) => {
      try {
        const payload = await financeService.getInvoiceHtml(ch.id);
        await printPdfViaDesktop(payload, showToast);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderInvoice'),
          'error',
        );
      }
    },
    [showToast, t],
  );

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

  const chargeColumns = useMemo<Array<DataTableColumn<RentChargeRecord, unknown>>>(
    () => [
      { accessorKey: 'periodMonth', header: t('finance:columns.period') },
      { accessorKey: 'leaseNumber', header: t('finance:columns.leaseNumber') },
      {
        accessorKey: 'tenantName',
        header: t('finance:columns.tenant'),
        truncate: true,
        maxWidth: 170,
      },
      { accessorKey: 'roomNumber', header: t('finance:columns.room') },
      {
        accessorKey: 'amountCents',
        header: t('finance:columns.billed'),
        cell: (i) => {
          const ch = i.row.original;
          return (
            <Stack spacing={0.5}>
              <span>{formatMoney(i.getValue<number>())}</span>
              {ch.vatCents > 0 || ch.utilitiesTotalCents > 0 || ch.lateFeeCents > 0 ? (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
                  {ch.vatCents > 0 ? (
                    <Chip size="small" label={t('finance:generate.vatLabel')} variant="outlined" />
                  ) : null}
                  {ch.utilitiesTotalCents > 0 ? (
                    <Chip
                      size="small"
                      label={`+${formatMoney(ch.utilitiesTotalCents)}`}
                      color="info"
                      variant="outlined"
                    />
                  ) : null}
                  {ch.lateFeeCents > 0 ? (
                    <Chip
                      size="small"
                      label={`+${formatMoney(ch.lateFeeCents)}`}
                      color="warning"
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
        id: 'actions',
        header: t('finance:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const ch = info.row.original;
          const isOverduePending =
            canAdjust &&
            (ch.status === 'OPEN' || ch.status === 'PARTIAL') &&
            ch.lateFeeDecision === 'PENDING' &&
            new Date(ch.dueDate).getTime() < Date.now() &&
            ch.outstandingCents > 0;
          return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <Tooltip title={t('finance:tooltips.viewInvoice')}>
                <IconButton size="small" onClick={() => setSelectedChargeId(ch.id)}>
                  <VisibilityOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t('finance:tooltips.printInvoice')}>
                <IconButton size="small" onClick={() => void handlePrintInvoice(ch)}>
                  <PrintOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {isOverduePending ? (
                <Tooltip title={t('finance:tooltips.reviewLateFee')}>
                  <IconButton
                    size="small"
                    color="warning"
                    onClick={() => setLateFeePrompt(toOverduePrompt(ch))}
                  >
                    <GavelOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
              {ch.status !== 'PAID' && ch.status !== 'VOID' ? (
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
              ) : null}
            </Stack>
          );
        },
      },
    ],
    [canAdjust, formatMoney, handlePrintInvoice, t, toOverduePrompt],
  );

  const ledgerColumns = useMemo<Array<DataTableColumn<PaymentEntryRecord, unknown>>>(
    () => [
      { accessorKey: 'entryNumber', header: t('finance:columns.entryNumber') },
      {
        accessorKey: 'entryType',
        header: t('finance:columns.type'),
        cell: (i) => <StatusChip status={i.getValue<PaymentEntryRecord['entryType']>()} />,
      },
      {
        accessorKey: 'tenantName',
        header: t('finance:columns.tenant'),
        truncate: true,
        maxWidth: 180,
      },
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

  const expenseColumns = useMemo<Array<DataTableColumn<ExpenseRecord, unknown>>>(
    () => [
      { accessorKey: 'expenseNumber', header: t('finance:columns.refNumber') },
      {
        accessorKey: 'title',
        header: t('finance:columns.title'),
        truncate: true,
        maxWidth: 200,
      },
      {
        accessorKey: 'category',
        header: t('finance:columns.category'),
        truncate: true,
        maxWidth: 140,
      },
      {
        accessorKey: 'buildingName',
        header: t('finance:columns.building'),
        truncate: true,
        maxWidth: 160,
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
            } satisfies DataTableColumn<ExpenseRecord, unknown>,
          ]
        : []),
    ],
    [canAdjust, formatMoney, t],
  );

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
  const charges = chargesQuery.data?.items ?? [];
  const selectedCharge = selectedChargeId
    ? (charges.find((c) => c.id === selectedChargeId) ?? null)
    : null;
  const pendingOverduePrompts = overduePromptsQuery.data ?? [];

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
            <Button variant="outlined" onClick={() => setGenerateDialogOpen(true)}>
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

      {overviewQuery.isLoading && !overview ? (
        <Skeleton variant="rounded" height={116} />
      ) : overview ? (
        <FinanceKpiStrip overview={overview} />
      ) : null}

      {canAdjust && pendingOverduePrompts.length > 0 ? (
        <Alert
          severity="warning"
          variant="outlined"
          action={
            <Button
              size="small"
              color="warning"
              variant="contained"
              onClick={() => setLateFeePrompt(pendingOverduePrompts[0]!)}
            >
              {t('dashboard:overview.sections.reviewFee')}
            </Button>
          }
        >
          <strong>
            {t('dashboard:overview.sections.pendingLateFeesTitle', {
              count: pendingOverduePrompts.length,
            })}
          </strong>
          {' — '}
          {t('dashboard:overview.sections.pendingLateFeesDesc')}
        </Alert>
      ) : null}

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
          loading={chargesQuery.isLoading}
          fetching={chargesQuery.isFetching}
          searchPlaceholder={t('finance:searchCharges')}
        />
      ) : tab === 'ledger' ? (
        <DataTable
          data={paymentsQuery.data?.items ?? []}
          columns={ledgerColumns}
          loading={paymentsQuery.isLoading}
          fetching={paymentsQuery.isFetching}
          searchPlaceholder={t('finance:searchLedger')}
        />
      ) : (
        <DataTable
          data={expensesQuery.data?.items ?? []}
          columns={expenseColumns}
          loading={expensesQuery.isLoading}
          fetching={expensesQuery.isFetching}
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

      <GenerateChargesDialog
        open={generateDialogOpen}
        periodMonth={periodMonth}
        buildingId={activeBuildingId || undefined}
        onClose={() => setGenerateDialogOpen(false)}
        onGenerated={refreshFinance}
      />

      <ChargeDetailsDrawer
        charge={selectedCharge}
        canEdit={canAdjust}
        onClose={() => setSelectedChargeId(null)}
        onOpenLateFee={(ch) => setLateFeePrompt(toOverduePrompt(ch))}
        onChanged={refreshFinance}
      />

      <LateFeeDecisionDialog
        prompt={lateFeePrompt}
        onClose={() => setLateFeePrompt(null)}
        onCompleted={refreshFinance}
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
