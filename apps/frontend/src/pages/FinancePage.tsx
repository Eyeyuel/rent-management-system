import AddIcon from '@mui/icons-material/Add';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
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
  Tooltip,
  Typography,
} from '@mui/material';
import type {
  AppLanguage,
  ExpenseRecord,
  PaymentEntryRecord,
  RentChargeRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { formatDisplayDate, formatDualCalendarDate } from '@rent/shared-utils';
import { reversePaymentSchema, voidExpenseSchema } from '@rent/shared-validation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import {
  ConfirmReasonDialog,
  DataTable,
  type DataTableColumn,
  ErrorState,
  PageHeader,
  PrintLanguageMenuButton,
  StatusChip,
  useToast,
} from '../components/index.ts';
import { ChargeDetailsHost } from '../features/finance/ChargeDetailsHost.tsx';
import { BankIcon } from '../features/finance/BankIcon.tsx';
import { FinanceKpiStrip } from '../features/finance/FinanceKpiStrip.tsx';
import { PostAdjustmentDialog } from '../features/finance/PostAdjustmentDialog.tsx';
import { RecordExpenseDialog } from '../features/finance/RecordExpenseDialog.tsx';
import {
  type PaymentDialogPreset,
  RecordPaymentDialog,
} from '../features/finance/RecordPaymentDialog.tsx';
import {
  buildChargePaymentPreset,
  buildReminderPaymentPreset,
} from '../features/finance/payment-preset.ts';
import { LeaseDetailsHost } from '../features/tenants/LeaseDetailsHost.tsx';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import { financeService } from '../services/finance.service.ts';
import {
  invalidateFinanceGraph,
  invalidateLeasingGraph,
  queryKeys,
} from '../services/query-keys.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { printPdfViaDesktop } from '../utils/desktop-files.ts';

interface FinanceLocationState {
  openPaymentForReminder?: UpcomingPaymentReminderRecord;
}

type ChargeFilterKind = 'all' | 'due' | 'scheduled' | 'paid' | 'void';

export function FinancePage() {
  const { t, i18n } = useTranslation(['finance', 'dashboard', 'tenants', 'common']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const location = useLocation();
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const canAdjust = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const initialNavState = (location.state as FinanceLocationState | null) ?? null;

  const [handledLocationKey, setHandledLocationKey] = useState(location.key);
  const [tab, setTab] = useState<'charges' | 'ledger' | 'expenses'>('charges');
  const [chargeFilter, setChargeFilter] = useState<ChargeFilterKind>('all');
  const [{ startOfTodayMs, endOfTodayMs }] = useState(() => {
    const now = new Date();
    return {
      startOfTodayMs: Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
      endOfTodayMs: Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        23,
        59,
        59,
        999,
      ),
    };
  });
  const [selectedChargeId, setSelectedChargeId] = useState<string | null>(null);
  const [selectedLeaseId, setSelectedLeaseId] = useState<string | null>(null);
  const [returnChargeId, setReturnChargeId] = useState<string | null>(null);
  const [confirmedPayment, setConfirmedPayment] = useState<PaymentEntryRecord | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(() =>
    Boolean(initialNavState?.openPaymentForReminder?.chargeId),
  );
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(() =>
    initialNavState?.openPaymentForReminder?.chargeId
      ? buildReminderPaymentPreset(initialNavState.openPaymentForReminder)
      : null,
  );
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<PaymentEntryRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<ExpenseRecord | null>(null);

  if (location.key !== handledLocationKey) {
    setHandledLocationKey(location.key);
    const nextState = (location.state as FinanceLocationState | null) ?? null;
    if (nextState?.openPaymentForReminder?.chargeId) {
      setPaymentPreset(buildReminderPaymentPreset(nextState.openPaymentForReminder));
      setPaymentDialogOpen(true);
    }
  }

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
  const upcomingRemindersQuery = useQuery({
    queryKey: queryKeys.upcomingReminders(activeBuildingId, 10),
    queryFn: () => financeService.listUpcomingReminders(activeBuildingId || undefined, 10),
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
  const refreshLeaseAndFinance = useCallback(async () => {
    await Promise.all([invalidateFinanceGraph(queryClient), invalidateLeasingGraph(queryClient)]);
  }, [queryClient]);

  const renderLeaseNumberLink = useCallback(
    (leaseId: string, leaseNumber: string) => (
      <Tooltip title={t('tenants:tooltips.viewLeaseHistory')} describeChild>
        <Button
          size="small"
          variant="text"
          onClick={() => setSelectedLeaseId(leaseId)}
          sx={{
            px: 0.5,
            minWidth: 0,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {leaseNumber}
        </Button>
      </Tooltip>
    ),
    [t],
  );

  const handlePrintInvoice = useCallback(
    async (ch: RentChargeRecord, lang: AppLanguage) => {
      try {
        const payload = await financeService.getInvoiceHtml(ch.id, lang);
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
    async (entry: PaymentEntryRecord, lang: AppLanguage) => {
      try {
        const payload = await financeService.getReceiptHtml(entry.id, lang);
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
      {
        accessorKey: 'periodMonth',
        header: t('finance:columns.period'),
        cell: (i) => {
          const ch = i.row.original;
          const dueDual = formatDualCalendarDate(ch.dueDate, dualLocale);
          const coverage =
            ch.periodStartDate && ch.periodEndDate
              ? `${ch.periodStartDate.slice(0, 10)} → ${ch.periodEndDate.slice(0, 10)}`
              : ch.periodMonth;
          return (
            <Stack spacing={0.25}>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {coverage}
                </Typography>
                {ch.cycleMonths > 1 ? (
                  <Chip
                    size="small"
                    variant="outlined"
                    color="primary"
                    label={t('finance:cycleBadge', { months: ch.cycleMonths })}
                  />
                ) : null}
              </Stack>
              <Typography variant="caption" color="text.secondary">
                {t('finance:invoiceDrawer.dueDateLabel', {
                  date: dueDual.ec ? `${dueDual.gc} (${dueDual.ec})` : ch.dueDate.slice(0, 10),
                })}
              </Typography>
            </Stack>
          );
        },
      },
      {
        accessorKey: 'leaseNumber',
        header: t('finance:columns.leaseNumber'),
        cell: (i) => renderLeaseNumberLink(i.row.original.leaseId, i.row.original.leaseNumber),
      },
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
              {ch.vatCents > 0 || ch.utilitiesTotalCents > 0 ? (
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
        cell: (i) => {
          const ch = i.row.original;
          const dueMs = new Date(ch.dueDate).getTime();
          return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusChip status={ch.status} />
              {ch.status === 'OPEN' && dueMs < startOfTodayMs ? (
                <Chip
                  size="small"
                  color="error"
                  variant="outlined"
                  label={t('finance:timing.overdue')}
                />
              ) : ch.status === 'OPEN' && dueMs <= endOfTodayMs ? (
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  label={t('finance:timing.dueToday')}
                />
              ) : ch.status === 'OPEN' && dueMs > endOfTodayMs ? (
                <Chip size="small" variant="outlined" label={t('finance:timing.scheduled')} />
              ) : null}
            </Stack>
          );
        },
      },
      {
        id: 'actions',
        header: t('finance:columns.actions'),
        enableSorting: false,
        cell: (info) => {
          const ch = info.row.original;
          return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <Tooltip title={t('finance:tooltips.viewInvoice')}>
                <IconButton
                  size="small"
                  onClick={() => {
                    setReturnChargeId(null);
                    setConfirmedPayment(null);
                    setSelectedChargeId(ch.id);
                  }}
                >
                  <VisibilityOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <PrintLanguageMenuButton
                mode="icon"
                tooltip={t('finance:tooltips.printInvoice')}
                onSelectLanguage={(lang) => void handlePrintInvoice(ch, lang)}
              />
              {ch.status !== 'PAID' && ch.status !== 'VOID' ? (
                <Button
                  size="small"
                  startIcon={<ReceiptLongOutlinedIcon />}
                  onClick={() => {
                    setPaymentPreset(buildChargePaymentPreset(ch));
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
    [
      dualLocale,
      endOfTodayMs,
      formatMoney,
      handlePrintInvoice,
      renderLeaseNumberLink,
      startOfTodayMs,
      t,
    ],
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
      {
        accessorKey: 'leaseNumber',
        header: t('finance:columns.leaseNumber'),
        cell: (i) => renderLeaseNumberLink(i.row.original.leaseId, i.row.original.leaseNumber),
      },
      {
        accessorKey: 'paymentMethod',
        header: t('finance:columns.method'),
        cell: (i) => {
          const entry = i.row.original;
          const methodLabel = t(`common:status.${entry.paymentMethod}`, entry.paymentMethod);
          const metaParts = [
            entry.bankName,
            entry.chequeNumber
              ? t('finance:ledgerMeta.chequeShort', { value: entry.chequeNumber })
              : null,
            entry.referenceNumber
              ? t('finance:ledgerMeta.refShort', { value: entry.referenceNumber })
              : null,
            entry.depositDate
              ? t('finance:ledgerMeta.depositShort', { date: entry.depositDate.slice(0, 10) })
              : null,
          ].filter((part): part is string => Boolean(part));
          const summary = metaParts.join(' · ');
          const tooltipText = [summary, entry.reason].filter(Boolean).join(' — ');
          if (!summary && !entry.reason) {
            return methodLabel;
          }
          return (
            <Tooltip title={tooltipText} describeChild>
              <Stack spacing={0.25} sx={{ maxWidth: 230 }}>
                <Typography variant="body2" noWrap>
                  {methodLabel}
                </Typography>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                  {entry.bankName ? <BankIcon bankName={entry.bankName} size={16} /> : null}
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {summary || entry.reason}
                  </Typography>
                </Stack>
              </Stack>
            </Tooltip>
          );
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
              <PrintLanguageMenuButton
                mode="icon"
                tooltip={t('finance:tooltips.printReceipt')}
                onSelectLanguage={(lang) => void handlePrintReceipt(entry, lang)}
              />
              {canAdjust &&
              (entry.entryType === 'PAYMENT' || entry.entryType === 'DEPOSIT') &&
              !entry.isReversed ? (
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
    [canAdjust, formatMoney, handlePrintReceipt, renderLeaseNumberLink, t],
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
  const upcomingReminders = upcomingRemindersQuery.data ?? [];
  const hasUnpaidCharges = charges.some((c) => c.status === 'OPEN' && c.outstandingCents > 0);

  const dueCharges = charges.filter(
    (c) => c.status === 'OPEN' && new Date(c.dueDate).getTime() <= endOfTodayMs,
  );
  const scheduledCharges = charges.filter(
    (c) => c.status === 'OPEN' && new Date(c.dueDate).getTime() > endOfTodayMs,
  );
  const paidCharges = charges.filter((c) => c.status === 'PAID');
  const voidCharges = charges.filter((c) => c.status === 'VOID');

  const filteredCharges =
    chargeFilter === 'due'
      ? dueCharges
      : chargeFilter === 'scheduled'
        ? scheduledCharges
        : chargeFilter === 'paid'
          ? paidCharges
          : chargeFilter === 'void'
            ? voidCharges
            : charges;

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('finance:title')}
        subtitle={t('finance:subtitle')}
        actions={
          <>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              disabled={!hasUnpaidCharges}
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

      {upcomingReminders.length > 0 ? (
        <Alert
          severity={upcomingReminders.some((r) => r.urgency === 'DUE_TODAY') ? 'warning' : 'info'}
          variant="outlined"
          icon={<NotificationsActiveOutlinedIcon />}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('finance:upcomingBanner.title', { count: upcomingReminders.length })}
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {t('finance:upcomingBanner.desc')}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
            {upcomingReminders.slice(0, 6).map((r) => {
              const dual = formatDualCalendarDate(r.dueDate, dualLocale);
              const dueLabel = dual.ec ? dual.ec : r.dueDate.slice(0, 10);
              const dayText =
                r.daysUntilDue <= 0
                  ? t('dashboard:overview.notifications.dueToday')
                  : r.daysUntilDue === 1
                    ? t('dashboard:overview.notifications.dueInOneDay')
                    : t('dashboard:overview.notifications.dueInDays', { days: r.daysUntilDue });
              return (
                <Chip
                  key={r.id}
                  size="small"
                  clickable
                  color={
                    r.urgency === 'DUE_TODAY'
                      ? 'error'
                      : r.urgency === 'DUE_SOON'
                        ? 'warning'
                        : 'info'
                  }
                  variant="outlined"
                  label={`${r.tenantName} · ${t('finance:generate.roomLabel', { roomNumber: r.roomNumber })} · ${dayText} (${dueLabel}) · ${formatMoney(r.outstandingCents)}`}
                  onClick={() => {
                    setReturnChargeId(null);
                    setConfirmedPayment(null);
                    setSelectedChargeId(r.chargeId);
                  }}
                />
              );
            })}
          </Stack>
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
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
            {(
              [
                ['all', t('finance:filters.all', { count: charges.length })],
                ['due', t('finance:filters.due', { count: dueCharges.length })],
                ['scheduled', t('finance:filters.scheduled', { count: scheduledCharges.length })],
                ['paid', t('finance:filters.paid', { count: paidCharges.length })],
                ['void', t('finance:filters.void', { count: voidCharges.length })],
              ] as const
            ).map(([key, label]) => (
              <Chip
                key={key}
                size="small"
                clickable
                label={label}
                color={chargeFilter === key ? 'primary' : 'default'}
                variant={chargeFilter === key ? 'filled' : 'outlined'}
                onClick={() => setChargeFilter(key)}
              />
            ))}
          </Stack>
          <DataTable
            data={filteredCharges}
            columns={chargeColumns}
            loading={chargesQuery.isLoading}
            fetching={chargesQuery.isFetching}
            searchPlaceholder={t('finance:searchCharges')}
          />
        </Stack>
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
        charges={charges}
        initialPreset={paymentPreset}
        onClose={() => {
          setPaymentDialogOpen(false);
          setPaymentPreset(null);
        }}
        onSaved={async (createdPayment) => {
          if (selectedChargeId && createdPayment?.chargeId) {
            setConfirmedPayment(createdPayment);
            setSelectedChargeId(createdPayment.chargeId);
          }
          await refreshFinance();
        }}
      />

      <ChargeDetailsHost
        chargeId={selectedChargeId}
        cachedCharges={charges}
        canEdit={canAdjust}
        confirmedPayment={confirmedPayment}
        onClose={() => {
          setSelectedChargeId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
        }}
        onChanged={refreshLeaseAndFinance}
        onViewLease={(leaseId) => {
          setReturnChargeId(selectedChargeId);
          setSelectedChargeId(null);
          setSelectedLeaseId(leaseId);
        }}
        onPayCharge={(ch) => {
          setConfirmedPayment(null);
          setPaymentPreset(buildChargePaymentPreset(ch));
          setPaymentDialogOpen(true);
        }}
      />

      <LeaseDetailsHost
        leaseId={selectedLeaseId}
        cachedLeases={leases}
        canManage={canAdjust}
        onClose={() => {
          setSelectedLeaseId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
        }}
        onBack={
          returnChargeId
            ? () => {
                setSelectedLeaseId(null);
                setSelectedChargeId(returnChargeId);
                setReturnChargeId(null);
              }
            : undefined
        }
        backLabel={returnChargeId ? t('tenants:drawer.backToInvoice') : undefined}
        onChanged={refreshLeaseAndFinance}
        onInspectCharge={(ch) => {
          setSelectedLeaseId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
          setSelectedChargeId(ch.id);
        }}
        onPayCharge={(ch) => {
          setConfirmedPayment(null);
          setPaymentPreset(buildChargePaymentPreset(ch));
          setPaymentDialogOpen(true);
        }}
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
