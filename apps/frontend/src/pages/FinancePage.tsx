import AddIcon from '@mui/icons-material/Add';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import UndoIcon from '@mui/icons-material/Undo';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import {
  Alert,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  type AppLanguage,
  type BatchNoticeContext,
  type ChargeFilterBucket,
  CHARGE_SORT_KEYS,
  type ChargeSortKey,
  EXPENSE_SORT_KEYS,
  type ExpenseSortKey,
  EXPENSE_STATUS_FILTERS,
  type ExpenseStatusFilter,
  type ExpenseRecord,
  LEDGER_ENTRY_TYPES,
  type LedgerEntryType,
  PAYMENT_METHODS,
  type PaymentEntryRecord,
  type PaymentMethod,
  PAYMENT_SORT_KEYS,
  type PaymentSortKey,
  type RentChargeRecord,
  type UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { formatDisplayDate, formatDualCalendarDate } from '@rent/shared-utils';
import { reversePaymentSchema, voidExpenseSchema } from '@rent/shared-validation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import {
  BatchSelectionBar,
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
import { reportsService } from '../services/reports.service.ts';
import { tenantsLeasesService } from '../services/tenants-leases.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import {
  type ExportedFileNotice,
  printBatchPdfsViaDesktop,
  printPdfViaDesktop,
  saveBatchExportedDocumentsViaDesktop,
  saveExportedDocumentViaDesktop,
} from '../utils/desktop-files.ts';

interface FinanceLocationState {
  openPaymentForReminder?: UpcomingPaymentReminderRecord;
}

const MS_PER_DAY = 86_400_000;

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
  const [prevBuildingId, setPrevBuildingId] = useState(activeBuildingId);
  const [tab, setTab] = useState<'charges' | 'ledger' | 'expenses'>('charges');
  const [lastExport, setLastExport] = useState<ExportedFileNotice | null>(null);

  // Tab 1: Invoices & Notices server filters
  const [chargeBucket, setChargeBucket] = useState<ChargeFilterBucket>('all');
  const [chargeSearch, setChargeSearch] = useState('');
  const [debouncedChargeSearch, setDebouncedChargeSearch] = useState('');
  const [chargePeriodMonth, setChargePeriodMonth] = useState('');
  const [chargeSort, setChargeSort] = useState<ChargeSortKey>('priority');
  const [chargePage, setChargePage] = useState(0);
  const [chargePageSize, setChargePageSize] = useState(25);
  const [selectedChargeIds, setSelectedChargeIds] = useState<Set<string>>(() => new Set());
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState(false);

  // Tab 2: Payment History server filters
  const [paymentSearch, setPaymentSearch] = useState('');
  const [debouncedPaymentSearch, setDebouncedPaymentSearch] = useState('');
  const [entryTypeFilter, setEntryTypeFilter] = useState<LedgerEntryType | ''>('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<PaymentMethod | ''>('');
  const [paymentDateFrom, setPaymentDateFrom] = useState('');
  const [paymentDateTo, setPaymentDateTo] = useState('');
  const [paymentSort, setPaymentSort] = useState<PaymentSortKey>('paidAtDesc');
  const [paymentPage, setPaymentPage] = useState(0);
  const [paymentPageSize, setPaymentPageSize] = useState(25);

  // Tab 3: Operating Expenses server filters
  const [expenseSearch, setExpenseSearch] = useState('');
  const [debouncedExpenseSearch, setDebouncedExpenseSearch] = useState('');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<ExpenseStatusFilter>('all');
  const [expenseDateFrom, setExpenseDateFrom] = useState('');
  const [expenseDateTo, setExpenseDateTo] = useState('');
  const [expenseSort, setExpenseSort] = useState<ExpenseSortKey>('expenseDateDesc');
  const [expensePage, setExpensePage] = useState(0);
  const [expensePageSize, setExpensePageSize] = useState(25);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedChargeSearch(chargeSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [chargeSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedPaymentSearch(paymentSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [paymentSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedExpenseSearch(expenseSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [expenseSearch]);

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

  if (prevBuildingId !== activeBuildingId) {
    setPrevBuildingId(activeBuildingId);
    setChargePage(0);
    setPaymentPage(0);
    setExpensePage(0);
    setSelectedChargeIds(new Set());
    setSelectedPaymentIds(new Set());
  }

  const chargeParamsKey = `${chargeBucket}|${debouncedChargeSearch}|${chargePeriodMonth}|${chargeSort}|${chargePage}|${chargePageSize}`;
  const paymentParamsKey = `${debouncedPaymentSearch}|${entryTypeFilter}|${paymentMethodFilter}|${paymentDateFrom}|${paymentDateTo}|${paymentSort}|${paymentPage}|${paymentPageSize}`;
  const expenseParamsKey = `${debouncedExpenseSearch}|${expenseStatusFilter}|${expenseDateFrom}|${expenseDateTo}|${expenseSort}|${expensePage}|${expensePageSize}`;

  const overviewQuery = useQuery({
    queryKey: queryKeys.financeOverview(activeBuildingId),
    queryFn: () => financeService.getOverview(activeBuildingId || undefined),
    placeholderData: keepPreviousData,
  });
  const chargesQuery = useQuery({
    queryKey: queryKeys.financeCharges(activeBuildingId, chargeParamsKey),
    queryFn: () =>
      financeService.listCharges({
        page: chargePage + 1,
        pageSize: chargePageSize,
        buildingId: activeBuildingId || undefined,
        bucket: chargeBucket,
        search: debouncedChargeSearch || undefined,
        periodMonth: chargePeriodMonth || undefined,
        sortBy: chargeSort,
      }),
    placeholderData: keepPreviousData,
  });
  const unpaidChargesQuery = useQuery({
    queryKey: queryKeys.financeCharges(activeBuildingId, 'open-dialog-options'),
    queryFn: () =>
      financeService.listCharges({
        page: 1,
        pageSize: 200,
        buildingId: activeBuildingId || undefined,
        status: 'OPEN',
        sortBy: 'dueDateAsc',
      }),
    enabled: paymentDialogOpen && !paymentPreset,
  });
  const upcomingRemindersQuery = useQuery({
    queryKey: queryKeys.upcomingReminders(activeBuildingId, 10),
    queryFn: () => financeService.listUpcomingReminders(activeBuildingId || undefined, 10),
    placeholderData: keepPreviousData,
  });
  const paymentsQuery = useQuery({
    queryKey: queryKeys.financePayments(activeBuildingId, paymentParamsKey),
    queryFn: () =>
      financeService.listPayments({
        page: paymentPage + 1,
        pageSize: paymentPageSize,
        buildingId: activeBuildingId || undefined,
        search: debouncedPaymentSearch || undefined,
        entryType: entryTypeFilter || undefined,
        paymentMethod: paymentMethodFilter || undefined,
        dateFrom: paymentDateFrom || undefined,
        dateTo: paymentDateTo || undefined,
        sortBy: paymentSort,
      }),
    placeholderData: keepPreviousData,
  });
  const expensesQuery = useQuery({
    queryKey: queryKeys.financeExpenses(activeBuildingId, expenseParamsKey),
    queryFn: () =>
      financeService.listExpenses({
        page: expensePage + 1,
        pageSize: expensePageSize,
        buildingId: activeBuildingId || undefined,
        search: debouncedExpenseSearch || undefined,
        status: expenseStatusFilter,
        dateFrom: expenseDateFrom || undefined,
        dateTo: expenseDateTo || undefined,
        sortBy: expenseSort,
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
        const saved = await printPdfViaDesktop(payload, showToast);
        if (saved) {
          setLastExport({ ...saved, kind: 'pdf' });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderInvoice'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  const handlePrintBatchNotices = useCallback(
    async (chargeIds: string[], lang: AppLanguage, context?: BatchNoticeContext) => {
      if (chargeIds.length === 0) return;
      setBatchBusy(true);
      try {
        const payload = await financeService.getBatchInvoicesHtml(chargeIds, lang, context);
        const saved = await printPdfViaDesktop(payload, showToast);
        if (saved) {
          setLastExport({ ...saved, kind: 'pdf' });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderBatchNotices'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const handlePrintBatchSeparatePdfs = useCallback(
    async (chargeIds: string[], lang: AppLanguage, folderPrefix: string) => {
      if (chargeIds.length === 0) return;
      setBatchBusy(true);
      try {
        const result = await financeService.getBatchInvoiceItems(chargeIds, lang);
        const saved = await printBatchPdfsViaDesktop(result.items, showToast, {
          batchFolderName: `${folderPrefix}_${new Date().toISOString().slice(0, 10)}`,
        });
        if (saved) {
          setLastExport(saved);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderBatchNotices'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const handleExportBatchOverdueWords = useCallback(
    async (leaseIds: string[], lang: AppLanguage) => {
      if (leaseIds.length === 0) return;
      setBatchBusy(true);
      try {
        const result = await reportsService.exportBatchOverdueNoticesWord(leaseIds, lang);
        const saved = await saveBatchExportedDocumentsViaDesktop(result.items, 'word', showToast, {
          batchFolderName: `Overdue-Notices_${new Date().toISOString().slice(0, 10)}`,
        });
        if (saved) {
          setLastExport(saved);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToExportOverdueNotice'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const handleExportBatchReceiptSeparatePdfs = useCallback(
    async (paymentIds: string[], lang: AppLanguage) => {
      if (paymentIds.length === 0) return;
      setBatchBusy(true);
      try {
        const result = await financeService.getBatchReceiptItems(paymentIds, lang);
        const saved = await printBatchPdfsViaDesktop(result.items, showToast, {
          batchFolderName: `Payment-Receipts_${new Date().toISOString().slice(0, 10)}`,
        });
        if (saved) {
          setLastExport(saved);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderBatchReceipts'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const handlePrintBatchReceiptsCombined = useCallback(
    async (paymentIds: string[], lang: AppLanguage) => {
      if (paymentIds.length === 0) return;
      setBatchBusy(true);
      try {
        const payload = await financeService.getBatchReceiptsHtml(paymentIds, lang);
        const saved = await printPdfViaDesktop(payload, showToast);
        if (saved) {
          setLastExport({ ...saved, kind: 'pdf' });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToRenderBatchReceipts'),
          'error',
        );
      } finally {
        setBatchBusy(false);
      }
    },
    [showToast, t],
  );

  const handleExportOverdueNoticeWord = useCallback(
    async (ch: RentChargeRecord) => {
      try {
        const doc = await reportsService.exportOverdueNoticeWord(ch.leaseId);
        const saved = await saveExportedDocumentViaDesktop(doc, 'word', showToast, {
          successMessage: t('finance:toasts.savedOverdueNotice', { fileName: doc.fileName }),
        });
        if (saved) {
          setLastExport({ ...saved, kind: 'word' });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('finance:toasts.unableToExportOverdueNotice'),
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
        const saved = await printPdfViaDesktop(payload, showToast);
        if (saved) {
          setLastExport({ ...saved, kind: 'pdf' });
        }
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
      ...(!activeBuildingId
        ? [
            {
              accessorKey: 'buildingName',
              header: t('finance:columns.building'),
              truncate: true,
              maxWidth: 150,
            } satisfies DataTableColumn<RentChargeRecord, unknown>,
          ]
        : []),
      {
        accessorKey: 'leaseNumber',
        header: t('finance:columns.leaseNumber'),
        cell: (i) => renderLeaseNumberLink(i.row.original.leaseId, i.row.original.leaseNumber),
      },
      {
        accessorKey: 'tenantName',
        header: t('finance:columns.tenant'),
        truncate: true,
        maxWidth: 200,
        cell: (i) => {
          const ch = i.row.original;
          return (
            <Stack spacing={0.15} sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                {ch.tenantName}
              </Typography>
              {ch.tenantPhone ? (
                <Typography variant="caption" color="text.secondary" noWrap>
                  {ch.tenantPhone}
                </Typography>
              ) : null}
            </Stack>
          );
        },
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
          const daysOverdue =
            dueMs < startOfTodayMs
              ? Math.max(1, Math.ceil((startOfTodayMs - dueMs) / MS_PER_DAY))
              : 0;
          const daysUntilDue =
            dueMs > endOfTodayMs ? Math.max(1, Math.ceil((dueMs - endOfTodayMs) / MS_PER_DAY)) : 0;
          return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusChip status={ch.status} />
              {ch.status === 'OPEN' && dueMs < startOfTodayMs ? (
                <Chip
                  size="small"
                  color="error"
                  variant="outlined"
                  label={t('finance:timing.overdueDays', { days: daysOverdue })}
                />
              ) : ch.status === 'OPEN' && dueMs <= endOfTodayMs ? (
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  label={t('finance:timing.dueToday')}
                />
              ) : ch.status === 'OPEN' && daysUntilDue <= 10 ? (
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  label={t('finance:timing.dueInDays', { days: daysUntilDue })}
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
          const isOverdue = ch.status === 'OPEN' && new Date(ch.dueDate).getTime() < startOfTodayMs;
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
                tooltip={
                  ch.status === 'PAID'
                    ? t('finance:tooltips.printPaidStatementPdf')
                    : t('finance:tooltips.printNoticePdf')
                }
                onSelectLanguage={(lang) => void handlePrintInvoice(ch, lang)}
              />
              {isOverdue ? (
                <Tooltip title={t('finance:tooltips.exportOverdueNoticeWord')}>
                  <IconButton
                    size="small"
                    color="warning"
                    aria-label={t('finance:tooltips.exportOverdueNoticeWord')}
                    onClick={() => void handleExportOverdueNoticeWord(ch)}
                  >
                    <DescriptionOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : null}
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
      activeBuildingId,
      dualLocale,
      endOfTodayMs,
      formatMoney,
      handleExportOverdueNoticeWord,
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
      ...(!activeBuildingId
        ? [
            {
              accessorKey: 'buildingName',
              header: t('finance:columns.building'),
              truncate: true,
              maxWidth: 150,
            } satisfies DataTableColumn<PaymentEntryRecord, unknown>,
          ]
        : []),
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
            entry.depositDate &&
            (entry.paymentMethod === 'CHECK' ||
              entry.depositDate.slice(0, 10) !== entry.paidAt.slice(0, 10))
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
    [activeBuildingId, canAdjust, formatMoney, handlePrintReceipt, renderLeaseNumberLink, t],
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

  const overview = overviewQuery.data;
  const leases = leasesQuery.data?.items ?? [];
  const buildings = buildingsQuery.data ?? [];
  const charges = useMemo(() => chargesQuery.data?.items ?? [], [chargesQuery.data?.items]);
  const chargesTotal = chargesQuery.data?.total ?? charges.length;
  const upcomingReminders = upcomingRemindersQuery.data ?? [];
  const hasUnpaidCharges =
    (overview?.openChargeCount ?? 0) + (overview?.scheduledChargeCount ?? 0) > 0 ||
    charges.some((c) => c.status === 'OPEN' && c.outstandingCents > 0);

  const fallbackCounts = useMemo(() => {
    let overdue = 0;
    let dueToday = 0;
    let dueSoon = 0;
    let upcoming = 0;
    let paid = 0;
    let voidCount = 0;
    const dueSoonEndMs = endOfTodayMs + 10 * MS_PER_DAY;
    for (const c of charges) {
      if (c.status === 'PAID') {
        paid += 1;
        continue;
      }
      if (c.status === 'VOID') {
        voidCount += 1;
        continue;
      }
      const dueMs = new Date(c.dueDate).getTime();
      if (dueMs < startOfTodayMs) {
        overdue += 1;
      } else {
        upcoming += 1;
        if (dueMs <= endOfTodayMs) dueToday += 1;
        if (dueMs <= dueSoonEndMs) dueSoon += 1;
      }
    }
    return {
      all: chargesTotal,
      overdue,
      dueToday,
      dueSoon,
      upcoming,
      paid,
      void: voidCount,
    };
  }, [charges, chargesTotal, endOfTodayMs, startOfTodayMs]);

  const counts = chargesQuery.data?.counts ?? fallbackCounts;

  const chargeSummary = useMemo(() => {
    if (chargesQuery.data?.summary) {
      return chargesQuery.data.summary;
    }
    let totalBilledCents = 0;
    let totalPaidCents = 0;
    let totalOutstandingCents = 0;
    for (const c of charges) {
      totalBilledCents += c.amountCents;
      totalPaidCents += c.paidCents;
      totalOutstandingCents += c.outstandingCents;
    }
    return { totalBilledCents, totalPaidCents, totalOutstandingCents };
  }, [charges, chargesQuery.data?.summary]);

  const selectedChargesArray = useMemo(() => Array.from(selectedChargeIds), [selectedChargeIds]);
  const selectedPaymentsArray = useMemo(() => Array.from(selectedPaymentIds), [selectedPaymentIds]);
  const selectedOverdueLeaseIds = useMemo(
    () =>
      Array.from(
        new Set(
          charges
            .filter(
              (c) =>
                selectedChargeIds.has(c.id) &&
                c.status === 'OPEN' &&
                new Date(c.dueDate).getTime() < startOfTodayMs,
            )
            .map((c) => c.leaseId),
        ),
      ),
    [charges, selectedChargeIds, startOfTodayMs],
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

  const hasChargeFilters = Boolean(
    chargeBucket !== 'all' || chargeSearch || chargePeriodMonth || chargeSort !== 'priority',
  );
  const hasPaymentFilters = Boolean(
    paymentSearch ||
    entryTypeFilter ||
    paymentMethodFilter ||
    paymentDateFrom ||
    paymentDateTo ||
    paymentSort !== 'paidAtDesc',
  );
  const hasExpenseFilters = Boolean(
    expenseSearch ||
    expenseStatusFilter !== 'all' ||
    expenseDateFrom ||
    expenseDateTo ||
    expenseSort !== 'expenseDateDesc',
  );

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

      <ExportResultBanner file={lastExport} onDismiss={() => setLastExport(null)} />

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
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 0.5 }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {t('finance:upcomingBanner.title', { count: upcomingReminders.length })}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setTab('charges');
                  setChargeBucket('due_soon');
                  setChargePage(0);
                }}
              >
                {t('finance:batch.viewAllDueSoon', { count: upcomingReminders.length })}
              </Button>
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="contained"
                disabled={batchBusy}
                label={t('finance:batch.exportDueSoonSeparatePdfs')}
                onSelectLanguage={(lang) =>
                  void handlePrintBatchSeparatePdfs(
                    upcomingReminders.map((r) => r.chargeId),
                    lang,
                    'Rent-Notices_Due-Soon',
                  )
                }
              />
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="outlined"
                disabled={batchBusy}
                label={t('finance:batch.printDueSoonNotices')}
                onSelectLanguage={(lang) =>
                  void handlePrintBatchNotices(
                    upcomingReminders.map((r) => r.chargeId),
                    lang,
                    'due-soon',
                  )
                }
              />
            </Stack>
          </Stack>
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
        <Tab value="charges" label={t('finance:tabs.charges', { count: counts.all })} />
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
                ['all', t('finance:filters.all', { count: counts.all }), 'primary'],
                ['overdue', t('finance:filters.overdue', { count: counts.overdue }), 'error'],
                ['due_today', t('finance:filters.dueToday', { count: counts.dueToday }), 'warning'],
                ['due_soon', t('finance:filters.dueSoon', { count: counts.dueSoon }), 'info'],
                ['upcoming', t('finance:filters.upcoming', { count: counts.upcoming }), 'primary'],
                ['paid', t('finance:filters.paid', { count: counts.paid }), 'success'],
                ['void', t('finance:filters.void', { count: counts.void }), 'default'],
              ] as const
            ).map(([key, label, chipColor]) => (
              <Chip
                key={key}
                size="small"
                clickable
                label={label}
                color={chargeBucket === key ? chipColor : 'default'}
                variant={chargeBucket === key ? 'filled' : 'outlined'}
                onClick={() => {
                  setChargeBucket(key);
                  setChargePage(0);
                  setSelectedChargeIds(new Set());
                }}
              />
            ))}
          </Stack>

          {selectedChargesArray.length > 0 ? (
            <BatchSelectionBar
              selectedLabel={t('finance:batch.selectedCount', {
                count: selectedChargesArray.length,
              })}
              clearLabel={t('finance:batch.clearSelection')}
              busy={batchBusy}
              onClear={() => setSelectedChargeIds(new Set())}
            >
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="contained"
                disabled={batchBusy}
                label={t('finance:batch.exportSeparatePdfs')}
                onSelectLanguage={(lang) =>
                  void handlePrintBatchSeparatePdfs(
                    selectedChargesArray,
                    lang,
                    chargeBucket === 'overdue'
                      ? 'Rent-Notices_Overdue'
                      : chargeBucket === 'due_today'
                        ? 'Rent-Notices_Due-Today'
                        : chargeBucket === 'due_soon'
                          ? 'Rent-Notices_Due-Soon'
                          : 'Rent-Notices_Selected',
                  )
                }
              />
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="outlined"
                disabled={batchBusy}
                label={t('finance:batch.printSelectedNotices')}
                onSelectLanguage={(lang) => {
                  const batchContext: BatchNoticeContext =
                    chargeBucket === 'overdue'
                      ? 'overdue'
                      : chargeBucket === 'due_today'
                        ? 'due-today'
                        : chargeBucket === 'due_soon'
                          ? 'due-soon'
                          : chargeBucket === 'upcoming'
                            ? 'upcoming'
                            : 'selected';
                  void handlePrintBatchNotices(selectedChargesArray, lang, batchContext);
                }}
              />
              {selectedOverdueLeaseIds.length > 0 ? (
                <PrintLanguageMenuButton
                  mode="button"
                  size="small"
                  variant="outlined"
                  color="error"
                  disabled={batchBusy}
                  startIcon={<DescriptionOutlinedIcon fontSize="small" />}
                  label={t('finance:batch.exportOverdueWords')}
                  onSelectLanguage={(lang) =>
                    void handleExportBatchOverdueWords(selectedOverdueLeaseIds, lang)
                  }
                />
              ) : null}
            </BatchSelectionBar>
          ) : null}

          <DataTable
            serverMode
            data={charges}
            columns={chargeColumns}
            totalCount={chargesTotal}
            page={chargePage}
            pageSize={chargePageSize}
            onPageChange={setChargePage}
            onPageSizeChange={(nextSize) => {
              setChargePageSize(nextSize);
              setChargePage(0);
            }}
            searchValue={chargeSearch}
            onSearchChange={(next) => {
              setChargeSearch(next);
              setChargePage(0);
            }}
            selectable
            getRowId={(row) => row.id}
            selectedIds={selectedChargeIds}
            onSelectionChange={setSelectedChargeIds}
            loading={chargesQuery.isLoading}
            fetching={chargesQuery.isFetching}
            searchPlaceholder={t('finance:searchCharges')}
            toolbarExtra={
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                <TextField
                  size="small"
                  type="month"
                  label={t('finance:controls.billingMonth')}
                  value={chargePeriodMonth}
                  onChange={(e) => {
                    setChargePeriodMonth(e.target.value);
                    setChargePage(0);
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ width: 165 }}
                />
                <TextField
                  select
                  size="small"
                  label={t('finance:controls.sortBy')}
                  value={chargeSort}
                  onChange={(e) => {
                    setChargeSort(e.target.value as ChargeSortKey);
                    setChargePage(0);
                  }}
                  sx={{ minWidth: 230 }}
                >
                  {CHARGE_SORT_KEYS.map((key) => (
                    <MenuItem key={key} value={key}>
                      {t(
                        `finance:controls.${
                          key === 'priority'
                            ? 'sortPriority'
                            : key === 'dueDateAsc'
                              ? 'sortDueDateAsc'
                              : key === 'dueDateDesc'
                                ? 'sortDueDateDesc'
                                : key === 'amountDesc'
                                  ? 'sortAmountDesc'
                                  : 'sortTenantAsc'
                        }`,
                      )}
                    </MenuItem>
                  ))}
                </TextField>
                {hasChargeFilters ? (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => {
                      setChargeBucket('all');
                      setChargeSearch('');
                      setDebouncedChargeSearch('');
                      setChargePeriodMonth('');
                      setChargeSort('priority');
                      setChargePage(0);
                      setSelectedChargeIds(new Set());
                    }}
                  >
                    {t('finance:controls.clearFilters')}
                  </Button>
                ) : null}
              </Stack>
            }
            summaryBar={
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('finance:summary.chargesBar', {
                  count: chargesTotal,
                  billed: formatMoney(chargeSummary.totalBilledCents),
                  outstanding: formatMoney(chargeSummary.totalOutstandingCents),
                })}
              </Typography>
            }
          />
        </Stack>
      ) : tab === 'ledger' ? (
        <Stack spacing={1.5}>
          {selectedPaymentsArray.length > 0 ? (
            <BatchSelectionBar
              selectedLabel={t('finance:batch.selectedPaymentsCount', {
                count: selectedPaymentsArray.length,
              })}
              clearLabel={t('finance:batch.clearSelection')}
              busy={batchBusy}
              onClear={() => setSelectedPaymentIds(new Set())}
            >
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="contained"
                disabled={batchBusy}
                label={t('finance:batch.exportSeparateReceipts')}
                onSelectLanguage={(lang) =>
                  void handleExportBatchReceiptSeparatePdfs(selectedPaymentsArray, lang)
                }
              />
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="outlined"
                disabled={batchBusy}
                label={t('finance:batch.printCombinedReceipts')}
                onSelectLanguage={(lang) =>
                  void handlePrintBatchReceiptsCombined(selectedPaymentsArray, lang)
                }
              />
            </BatchSelectionBar>
          ) : null}
          <DataTable
            serverMode
            data={paymentsQuery.data?.items ?? []}
            columns={ledgerColumns}
            totalCount={paymentsQuery.data?.total ?? 0}
            page={paymentPage}
            pageSize={paymentPageSize}
            onPageChange={setPaymentPage}
            onPageSizeChange={(nextSize) => {
              setPaymentPageSize(nextSize);
              setPaymentPage(0);
            }}
            searchValue={paymentSearch}
            onSearchChange={(next) => {
              setPaymentSearch(next);
              setPaymentPage(0);
              setSelectedPaymentIds(new Set());
            }}
            selectable
            getRowId={(row) => row.id}
            selectedIds={selectedPaymentIds}
            onSelectionChange={setSelectedPaymentIds}
            loading={paymentsQuery.isLoading}
            fetching={paymentsQuery.isFetching}
            searchPlaceholder={t('finance:searchLedger')}
            toolbarExtra={
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                <TextField
                  select
                  size="small"
                  label={t('finance:controls.entryTypeFilter')}
                  value={entryTypeFilter}
                  onChange={(e) => {
                    setEntryTypeFilter(e.target.value as LedgerEntryType | '');
                    setPaymentPage(0);
                    setSelectedPaymentIds(new Set());
                  }}
                  sx={{ minWidth: 145 }}
                >
                  <MenuItem value="">{t('finance:controls.allTypes')}</MenuItem>
                  {LEDGER_ENTRY_TYPES.map((entryType) => (
                    <MenuItem key={entryType} value={entryType}>
                      {t(`common:status.${entryType}`, { defaultValue: entryType })}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label={t('finance:controls.paymentMethodFilter')}
                  value={paymentMethodFilter}
                  onChange={(e) => {
                    setPaymentMethodFilter(e.target.value as PaymentMethod | '');
                    setPaymentPage(0);
                    setSelectedPaymentIds(new Set());
                  }}
                  sx={{ minWidth: 155 }}
                >
                  <MenuItem value="">{t('finance:controls.allMethods')}</MenuItem>
                  {PAYMENT_METHODS.map((method) => (
                    <MenuItem key={method} value={method}>
                      {t(`common:status.${method}`, { defaultValue: method })}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  type="date"
                  label={t('finance:controls.dateFrom')}
                  value={paymentDateFrom}
                  onChange={(e) => {
                    setPaymentDateFrom(e.target.value);
                    setPaymentPage(0);
                    setSelectedPaymentIds(new Set());
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ width: 150 }}
                />
                <TextField
                  size="small"
                  type="date"
                  label={t('finance:controls.dateTo')}
                  value={paymentDateTo}
                  onChange={(e) => {
                    setPaymentDateTo(e.target.value);
                    setPaymentPage(0);
                    setSelectedPaymentIds(new Set());
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ width: 150 }}
                />
                <TextField
                  select
                  size="small"
                  label={t('finance:controls.sortBy')}
                  value={paymentSort}
                  onChange={(e) => {
                    setPaymentSort(e.target.value as PaymentSortKey);
                    setPaymentPage(0);
                  }}
                  sx={{ minWidth: 165 }}
                >
                  {PAYMENT_SORT_KEYS.map((key) => (
                    <MenuItem key={key} value={key}>
                      {t(
                        `finance:controls.${
                          key === 'paidAtAsc'
                            ? 'sortPaidAtAsc'
                            : key === 'amountDesc'
                              ? 'sortAmountDesc'
                              : 'sortPaidAtDesc'
                        }`,
                      )}
                    </MenuItem>
                  ))}
                </TextField>
                {hasPaymentFilters ? (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => {
                      setPaymentSearch('');
                      setDebouncedPaymentSearch('');
                      setEntryTypeFilter('');
                      setPaymentMethodFilter('');
                      setPaymentDateFrom('');
                      setPaymentDateTo('');
                      setPaymentSort('paidAtDesc');
                      setPaymentPage(0);
                      setSelectedPaymentIds(new Set());
                    }}
                  >
                    {t('finance:controls.clearFilters')}
                  </Button>
                ) : null}
              </Stack>
            }
            summaryBar={
              paymentsQuery.data?.summary ? (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {t('finance:summary.paymentsBar', {
                    count: paymentsQuery.data.total,
                    net: formatMoney(paymentsQuery.data.summary.totalNetAmountCents),
                    payments: paymentsQuery.data.summary.paymentCount,
                    deposits: paymentsQuery.data.summary.depositCount,
                    reversals: paymentsQuery.data.summary.reversalCount,
                  })}
                </Typography>
              ) : null
            }
          />
        </Stack>
      ) : (
        <DataTable
          serverMode
          data={expensesQuery.data?.items ?? []}
          columns={expenseColumns}
          totalCount={expensesQuery.data?.total ?? 0}
          page={expensePage}
          pageSize={expensePageSize}
          onPageChange={setExpensePage}
          onPageSizeChange={(nextSize) => {
            setExpensePageSize(nextSize);
            setExpensePage(0);
          }}
          searchValue={expenseSearch}
          onSearchChange={(next) => {
            setExpenseSearch(next);
            setExpensePage(0);
          }}
          loading={expensesQuery.isLoading}
          fetching={expensesQuery.isFetching}
          searchPlaceholder={t('finance:searchExpenses')}
          toolbarExtra={
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <TextField
                select
                size="small"
                label={t('finance:controls.expenseStatusFilter')}
                value={expenseStatusFilter}
                onChange={(e) => {
                  setExpenseStatusFilter(e.target.value as ExpenseStatusFilter);
                  setExpensePage(0);
                }}
                sx={{ minWidth: 135 }}
              >
                {EXPENSE_STATUS_FILTERS.map((st) => (
                  <MenuItem key={st} value={st}>
                    {t(
                      `finance:controls.${
                        st === 'active'
                          ? 'activeOnly'
                          : st === 'voided'
                            ? 'voidedOnly'
                            : 'allStatuses'
                      }`,
                    )}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                type="date"
                label={t('finance:controls.dateFrom')}
                value={expenseDateFrom}
                onChange={(e) => {
                  setExpenseDateFrom(e.target.value);
                  setExpensePage(0);
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 150 }}
              />
              <TextField
                size="small"
                type="date"
                label={t('finance:controls.dateTo')}
                value={expenseDateTo}
                onChange={(e) => {
                  setExpenseDateTo(e.target.value);
                  setExpensePage(0);
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 150 }}
              />
              <TextField
                select
                size="small"
                label={t('finance:controls.sortBy')}
                value={expenseSort}
                onChange={(e) => {
                  setExpenseSort(e.target.value as ExpenseSortKey);
                  setExpensePage(0);
                }}
                sx={{ minWidth: 165 }}
              >
                {EXPENSE_SORT_KEYS.map((key) => (
                  <MenuItem key={key} value={key}>
                    {t(
                      `finance:controls.${
                        key === 'expenseDateAsc'
                          ? 'sortExpenseDateAsc'
                          : key === 'amountDesc'
                            ? 'sortAmountDesc'
                            : 'sortExpenseDateDesc'
                      }`,
                    )}
                  </MenuItem>
                ))}
              </TextField>
              {hasExpenseFilters ? (
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => {
                    setExpenseSearch('');
                    setDebouncedExpenseSearch('');
                    setExpenseStatusFilter('all');
                    setExpenseDateFrom('');
                    setExpenseDateTo('');
                    setExpenseSort('expenseDateDesc');
                    setExpensePage(0);
                  }}
                >
                  {t('finance:controls.clearFilters')}
                </Button>
              ) : null}
            </Stack>
          }
          summaryBar={
            expensesQuery.data?.summary ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('finance:summary.expensesBar', {
                  count: expensesQuery.data.total,
                  total: formatMoney(expensesQuery.data.summary.totalActiveAmountCents),
                })}
              </Typography>
            ) : null
          }
        />
      )}

      <RecordPaymentDialog
        open={paymentDialogOpen}
        charges={unpaidChargesQuery.data?.items ?? charges}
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
