import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import {
  Button,
  Chip,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  type AppLanguage,
  ETHIOPIAN_BANKS,
  type ManagementReportKind,
  type PaymentEntryRecord,
  type RentChargeRecord,
} from '@rent/shared-types';
import type { ManagementReportFilterInput } from '@rent/shared-validation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  ErrorState,
  PageHeader,
  PrintLanguageMenuButton,
  StatCard,
  useToast,
} from '../components/index.ts';
import { BankIcon } from '../features/finance/BankIcon.tsx';
import { ChargeDetailsHost } from '../features/finance/ChargeDetailsHost.tsx';
import { PaymentDetailsHost } from '../features/finance/PaymentDetailsHost.tsx';
import { RecordPaymentDialog } from '../features/finance/RecordPaymentDialog.tsx';
import {
  type PaymentDialogPreset,
  buildChargePaymentPreset,
} from '../features/finance/payment-preset.ts';
import { CollapsibleBuildingSection } from '../features/reports/CollapsibleBuildingSection.tsx';
import { CollectedChannelStrip } from '../features/reports/CollectedChannelStrip.tsx';
import { ExpectedProgressStrip } from '../features/reports/ExpectedProgressStrip.tsx';
import { PortfolioShareStrip } from '../features/reports/PortfolioShareStrip.tsx';
import {
  buildExpectedColumns,
  buildRentCollectedColumns,
  buildUncollectedColumns,
} from '../features/reports/management-report-columns.tsx';
import { LeaseDetailsHost } from '../features/tenants/LeaseDetailsHost.tsx';
import { useInspectionDrawerStack } from '../hooks/useDrawerStack.ts';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import {
  invalidateFinanceGraph,
  invalidateLeasingGraph,
  queryKeys,
} from '../services/query-keys.ts';
import { reportsService } from '../services/reports.service.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';
import { printPdfViaDesktop, saveExportedDocumentViaDesktop } from '../utils/desktop-files.ts';

function addUtcDaysIso(baseIso: string, deltaDays: number): string {
  const dt = new Date(`${baseIso}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function shiftMonthIso(monthIso: string, deltaMonths: number): string {
  const [yRaw, mRaw] = monthIso.split('-');
  const dt = new Date(Date.UTC(Number(yRaw), Number(mRaw) - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function ManagementReportPage() {
  const { t, i18n } = useTranslation(['reports', 'tenants', 'finance', 'common', 'buildings']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const userRole = useAppStore((s) => s.currentUser?.role);
  const canManage = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [{ todayIso, currentMonth }] = useState(() => {
    const iso = new Date().toISOString().slice(0, 10);
    return { todayIso: iso, currentMonth: iso.slice(0, 7) };
  });

  const [kind, setKind] = useState<ManagementReportKind>('uncollected-accrual');
  const [buildingId, setBuildingId] = useState<string>('');
  const [asOfDate, setAsOfDate] = useState<string>(todayIso);
  const [fromDate, setFromDate] = useState<string>(`${currentMonth}-01`);
  const [toDate, setToDate] = useState<string>(todayIso);
  const [bankName, setBankName] = useState<string>('');
  const [expectedMonth, setExpectedMonth] = useState<string>(currentMonth);

  const [uncollectedFilter, setUncollectedFilter] = useState<'all' | 'unpaid' | 'litigation'>(
    'all',
  );
  const [expectedFilter, setExpectedFilter] = useState<'all' | 'pending' | 'collected'>('all');

  const [busy, setBusy] = useState<'excel' | 'pdf' | 'word' | null>(null);

  const drawerStack = useInspectionDrawerStack();
  const [confirmedPayment, setConfirmedPayment] = useState<PaymentEntryRecord | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentCharges, setPaymentCharges] = useState<RentChargeRecord[]>([]);
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(null);

  const filterInput = useMemo<ManagementReportFilterInput>(
    () => ({
      buildingId: buildingId || undefined,
      asOfDate,
      fromDate,
      toDate,
      expectedMonth,
      bankName: bankName || undefined,
      uncollectedStatus: uncollectedFilter,
      expectedStatus: expectedFilter,
    }),
    [
      asOfDate,
      bankName,
      buildingId,
      expectedFilter,
      expectedMonth,
      fromDate,
      toDate,
      uncollectedFilter,
    ],
  );

  const reportQuery = useQuery({
    queryKey: queryKeys.managementReports(filterInput),
    queryFn: () => reportsService.getManagementReports(filterInput),
    placeholderData: keepPreviousData,
  });

  const refreshAll = useCallback(async () => {
    await Promise.all([
      invalidateFinanceGraph(queryClient),
      invalidateLeasingGraph(queryClient),
      queryClient.invalidateQueries({ queryKey: ['reports', 'management'] }),
    ]);
  }, [queryClient]);

  const openPaymentForCharge = useCallback((charge: RentChargeRecord) => {
    setConfirmedPayment(null);
    setPaymentCharges([charge]);
    setPaymentPreset(buildChargePaymentPreset(charge));
    setPaymentDialogOpen(true);
  }, []);

  const handleExportExcel = async (lang: AppLanguage) => {
    setBusy('excel');
    try {
      const res = await reportsService.exportManagementExcel({ ...filterInput, kind }, lang);
      await saveExportedDocumentViaDesktop(res, 'excel', showToast, {
        successMessage: t('reports:toasts.exportedExcel', { fileName: res.fileName }),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('reports:toasts.exportExcelError'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportWord = async (lang: AppLanguage) => {
    setBusy('word');
    try {
      const res = await reportsService.exportManagementWord({ ...filterInput, kind }, lang);
      await saveExportedDocumentViaDesktop(res, 'word', showToast, {
        successMessage: t('reports:management.exports.exportedWordToast', {
          fileName: res.fileName,
        }),
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('reports:management.exports.exportWordErrorToast'),
        'error',
      );
    } finally {
      setBusy(null);
    }
  };

  const handleExportPdf = async (lang: AppLanguage) => {
    setBusy('pdf');
    try {
      const payload = await reportsService.exportManagementPdfHtml({ ...filterInput, kind }, lang);
      await printPdfViaDesktop(payload, showToast);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('reports:toasts.exportPdfError'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const colCtx = useMemo(
    () => ({
      t,
      formatMoney,
      dualLocale,
      onOpenLease: (leaseId: string) => {
        setConfirmedPayment(null);
        drawerStack.openRoot('lease', leaseId);
      },
      onOpenCharge: (chargeId: string) => {
        setConfirmedPayment(null);
        drawerStack.openRoot('charge', chargeId);
      },
    }),
    [drawerStack, dualLocale, formatMoney, t],
  );

  const uncollectedColumns = useMemo(() => buildUncollectedColumns(colCtx), [colCtx]);
  const collectedColumns = useMemo(() => buildRentCollectedColumns(colCtx), [colCtx]);
  const expectedColumns = useMemo(() => buildExpectedColumns(colCtx), [colCtx]);

  const data = reportQuery.data;

  const bankOptions = useMemo(() => {
    const names = new Set<string>(ETHIOPIAN_BANKS);
    for (const b of data?.collected.bankBreakdown ?? []) {
      if (b.bankName && !['CASH', 'BANK_TRANSFER', 'CHECK', 'MOBILE_MONEY'].includes(b.bankName)) {
        names.add(b.bankName);
      }
    }
    return Array.from(names);
  }, [data?.collected.bankBreakdown]);

  const scopeBadgeLabel = useMemo(() => {
    if (!data) return null;
    if (buildingId) {
      const selected = data.availableBuildings.find((b) => b.id === buildingId);
      if (selected) return `${selected.name} · ${selected.code}`;
    }
    return t('reports:management.scopeBadgeAll', { count: data.availableBuildings.length });
  }, [buildingId, data, t]);

  const uncollectedCounts = useMemo(() => {
    if (data?.uncollected.statusCounts) return data.uncollected.statusCounts;
    const allRows = (data?.uncollected.buildings ?? []).flatMap((b) => b.rows);
    const litigation = data?.uncollected.litigationCount ?? 0;
    const total = data?.uncollected.overdueTenantCount ?? allRows.length;
    return {
      all: total,
      unpaid: Math.max(0, total - litigation),
      litigation,
    };
  }, [data]);

  const expectedCounts = useMemo(() => {
    if (data?.expected.statusCounts) return data.expected.statusCounts;
    const total = data?.expected.totalCount ?? 0;
    const collected = data?.expected.collectedCount ?? 0;
    return {
      all: total,
      pending: Math.max(0, total - collected),
      collected,
    };
  }, [data]);

  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});

  const isBuildingExpanded = useCallback(
    (tabKind: ManagementReportKind, bldId: string, index: number, totalCount: number) => {
      const override = expandedOverrides[`${tabKind}:${bldId}`];
      if (override !== undefined) return override;
      return totalCount <= 4 || index < 2;
    },
    [expandedOverrides],
  );

  const toggleBuildingExpanded = useCallback(
    (tabKind: ManagementReportKind, bldId: string, index: number, totalCount: number) => {
      const key = `${tabKind}:${bldId}`;
      setExpandedOverrides((prev) => {
        const current = prev[key] ?? (totalCount <= 4 || index < 2);
        return { ...prev, [key]: !current };
      });
    },
    [],
  );

  const setAllBuildingsExpanded = useCallback(
    (tabKind: ManagementReportKind, bldIds: string[], expanded: boolean) => {
      setExpandedOverrides((prev) => {
        const next = { ...prev };
        for (const id of bldIds) {
          next[`${tabKind}:${id}`] = expanded;
        }
        return next;
      });
    },
    [],
  );

  const scrollToBuilding = useCallback((targetBuildingId: string) => {
    setExpandedOverrides((prev) => ({
      ...prev,
      [`uncollected-accrual:${targetBuildingId}`]: true,
    }));
    if (typeof document === 'undefined') return;
    const el = document.querySelector(`[data-building-id="${targetBuildingId}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const visibleUncollectedGroups = useMemo(
    () =>
      (data?.uncollected.buildings ?? [])
        .map((group) => ({
          group,
          filteredRows: group.rows.filter((r) =>
            uncollectedFilter === 'unpaid'
              ? !r.isUnderLitigation
              : uncollectedFilter === 'litigation'
                ? r.isUnderLitigation
                : true,
          ),
        }))
        .filter((item) => item.filteredRows.length > 0),
    [data?.uncollected.buildings, uncollectedFilter],
  );

  const visibleCollectedGroups = useMemo(
    () => data?.collected.buildings ?? [],
    [data?.collected.buildings],
  );

  const collectedSummaryMeta = useMemo(() => {
    let rentEntryCount = 0;
    let depositEntryCount = 0;
    for (const group of data?.collected.buildings ?? []) {
      for (const row of group.rows) {
        if (row.rentCollectedCents > 0) rentEntryCount += 1;
        if (row.guaranteeCents > 0) depositEntryCount += 1;
      }
    }
    const selectedBld = buildingId
      ? data?.availableBuildings.find((b) => b.id === buildingId)?.name
      : undefined;
    const scopeName = selectedBld ?? t('reports:management.filters.allBuildings');
    return { rentEntryCount, depositEntryCount, scopeName };
  }, [buildingId, data, t]);

  const visibleExpectedGroups = useMemo(
    () =>
      (data?.expected.buildings ?? [])
        .map((group) => ({
          group,
          filteredRows: group.rows.filter((r) =>
            expectedFilter === 'pending'
              ? r.remainingUncollectedCents > 0
              : expectedFilter === 'collected'
                ? r.remainingUncollectedCents === 0 && r.collectedCents > 0
                : true,
          ),
        }))
        .filter((item) => item.filteredRows.length > 0),
    [data?.expected.buildings, expectedFilter],
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('reports:management.title')}
        subtitle={t('reports:management.subtitle')}
        badge={
          scopeBadgeLabel ? (
            <Chip
              size="small"
              icon={<LayersOutlinedIcon />}
              color="primary"
              variant="outlined"
              label={scopeBadgeLabel}
            />
          ) : null
        }
        actions={
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="outlined"
              startIcon={<TableChartOutlinedIcon />}
              menuTitle={t('common:actions.chooseExportLanguage')}
              label={t('reports:management.exports.exportExcel')}
              disabled={busy !== null}
              onSelectLanguage={(lang) => void handleExportExcel(lang)}
            />
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="outlined"
              startIcon={<DescriptionOutlinedIcon />}
              menuTitle={t('common:actions.chooseExportLanguage')}
              label={t('reports:management.exports.exportWord')}
              disabled={busy !== null}
              onSelectLanguage={(lang) => void handleExportWord(lang)}
            />
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="contained"
              startIcon={<PictureAsPdfOutlinedIcon />}
              menuTitle={t('common:actions.chooseExportLanguage')}
              label={t('reports:management.exports.printPdf')}
              disabled={busy !== null}
              onSelectLanguage={(lang) => void handleExportPdf(lang)}
            />
          </Stack>
        }
      />

      <Tabs
        value={kind}
        onChange={(_e, next: ManagementReportKind) => setKind(next)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="uncollected-accrual" label={t('reports:management.tabs.uncollected')} />
        <Tab value="rent-collected" label={t('reports:management.tabs.collected')} />
        <Tab value="expected-vs-collected" label={t('reports:management.tabs.expected')} />
      </Tabs>

      {/* Compact Single-Row Filter Bar */}
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
          useFlexGap
        >
          <Stack
            direction="row"
            spacing={1.5}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            useFlexGap
          >
            <TextField
              select
              size="small"
              label={t('reports:management.filters.building')}
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              sx={{ minWidth: 210 }}
            >
              <MenuItem value="">{t('reports:management.filters.allBuildings')}</MenuItem>
              {(data?.availableBuildings ?? []).map((b) => (
                <MenuItem key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </MenuItem>
              ))}
            </TextField>

            {kind === 'uncollected-accrual' ? (
              <TextField
                size="small"
                type="date"
                label={t('reports:management.filters.asOfDate')}
                value={asOfDate}
                onChange={(e) => {
                  if (e.target.value) setAsOfDate(e.target.value);
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: 165 }}
              />
            ) : null}

            {kind === 'rent-collected' ? (
              <>
                <TextField
                  size="small"
                  type="date"
                  label={t('reports:management.filters.fromDate')}
                  value={fromDate}
                  onChange={(e) => {
                    if (e.target.value) setFromDate(e.target.value);
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: 160 }}
                />
                <TextField
                  size="small"
                  type="date"
                  label={t('reports:management.filters.toDate')}
                  value={toDate}
                  onChange={(e) => {
                    if (e.target.value) setToDate(e.target.value);
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: 160 }}
                />
                <TextField
                  select
                  size="small"
                  label={t('reports:management.filters.bank')}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  sx={{ minWidth: 195 }}
                >
                  <MenuItem value="">{t('reports:management.filters.allBanks')}</MenuItem>
                  {bankOptions.map((name) => (
                    <MenuItem key={name} value={name}>
                      {name}
                    </MenuItem>
                  ))}
                </TextField>
              </>
            ) : null}

            {kind === 'expected-vs-collected' ? (
              <TextField
                size="small"
                type="month"
                label={t('reports:management.filters.targetMonth')}
                value={expectedMonth}
                onChange={(e) => {
                  if (e.target.value) setExpectedMonth(e.target.value);
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: 170 }}
              />
            ) : null}
          </Stack>

          {kind === 'uncollected-accrual' ? (
            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
              {(
                [
                  ['all', t('reports:management.filters.statusAll'), uncollectedCounts.all],
                  [
                    'unpaid',
                    t('reports:management.filters.statusUnpaid'),
                    uncollectedCounts.unpaid,
                  ],
                  [
                    'litigation',
                    t('reports:management.filters.statusLitigation'),
                    uncollectedCounts.litigation,
                  ],
                ] as const
              ).map(([key, label, count]) => (
                <Chip
                  key={key}
                  size="small"
                  clickable
                  color={uncollectedFilter === key ? 'primary' : 'default'}
                  variant={uncollectedFilter === key ? 'filled' : 'outlined'}
                  label={t('reports:management.filters.chipWithCount', { label, count })}
                  onClick={() => setUncollectedFilter(key)}
                  className="tabular-nums"
                />
              ))}
            </Stack>
          ) : null}

          {kind === 'rent-collected' ? (
            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <Chip
                size="small"
                clickable
                color={
                  fromDate === `${currentMonth}-01` && toDate === todayIso ? 'primary' : 'default'
                }
                variant={
                  fromDate === `${currentMonth}-01` && toDate === todayIso ? 'filled' : 'outlined'
                }
                label={t('reports:management.filters.thisMonth')}
                onClick={() => {
                  setFromDate(`${currentMonth}-01`);
                  setToDate(todayIso);
                }}
              />
              <Chip
                size="small"
                clickable
                color={
                  fromDate === addUtcDaysIso(todayIso, -15) && toDate === todayIso
                    ? 'primary'
                    : 'default'
                }
                variant={
                  fromDate === addUtcDaysIso(todayIso, -15) && toDate === todayIso
                    ? 'filled'
                    : 'outlined'
                }
                label={t('reports:management.filters.last15Days')}
                onClick={() => {
                  setFromDate(addUtcDaysIso(todayIso, -15));
                  setToDate(todayIso);
                }}
              />
              <Chip
                size="small"
                clickable
                color={
                  fromDate === addUtcDaysIso(todayIso, -30) && toDate === todayIso
                    ? 'primary'
                    : 'default'
                }
                variant={
                  fromDate === addUtcDaysIso(todayIso, -30) && toDate === todayIso
                    ? 'filled'
                    : 'outlined'
                }
                label={t('reports:management.filters.last30Days')}
                onClick={() => {
                  setFromDate(addUtcDaysIso(todayIso, -30));
                  setToDate(todayIso);
                }}
              />
            </Stack>
          ) : null}

          {kind === 'expected-vs-collected' ? (
            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={t('reports:management.filters.prevMonth')}
                onClick={() => setExpectedMonth((m) => shiftMonthIso(m, -1))}
              />
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={t('reports:management.filters.thisMonth')}
                onClick={() => setExpectedMonth(currentMonth)}
              />
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={t('reports:management.filters.nextMonth')}
                onClick={() => setExpectedMonth((m) => shiftMonthIso(m, 1))}
              />
              {(
                [
                  ['all', t('reports:management.filters.statusAll'), expectedCounts.all],
                  [
                    'pending',
                    t('reports:management.filters.statusPending'),
                    expectedCounts.pending,
                  ],
                  [
                    'collected',
                    t('reports:management.filters.statusCollected'),
                    expectedCounts.collected,
                  ],
                ] as const
              ).map(([key, label, count]) => (
                <Chip
                  key={key}
                  size="small"
                  clickable
                  color={expectedFilter === key ? 'primary' : 'default'}
                  variant={expectedFilter === key ? 'filled' : 'outlined'}
                  label={t('reports:management.filters.chipWithCount', { label, count })}
                  onClick={() => setExpectedFilter(key)}
                  className="tabular-nums"
                />
              ))}
            </Stack>
          ) : null}
        </Stack>
      </Paper>

      {reportQuery.isError ? (
        <ErrorState
          title={t('reports:loadError')}
          message={
            reportQuery.error instanceof Error ? reportQuery.error.message : t('reports:loadError')
          }
          onRetry={() => void reportQuery.refetch()}
        />
      ) : null}

      {/* TAB 1: UNCOLLECTED / ACCRUAL */}
      {data && kind === 'uncollected-accrual' ? (
        <Stack spacing={2.5}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.unpaid')}
                value={formatMoney(data.uncollected.totalUnpaidCents)}
                tone={data.uncollected.totalUnpaidCents > 0 ? 'warning' : 'default'}
                caption={t('reports:management.kpis.nonLitigationLeases', {
                  count: uncollectedCounts.unpaid,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.underLitigation')}
                value={formatMoney(data.uncollected.totalUnderLitigationCents)}
                tone={data.uncollected.totalUnderLitigationCents > 0 ? 'error' : 'default'}
                caption={t('reports:management.kpis.litigationCount', {
                  count: data.uncollected.litigationCount,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.totalUncollected')}
                value={formatMoney(data.uncollected.grandTotalCents)}
                tone="primary"
                caption={t('reports:management.kpis.dueUpToAsOf', { date: data.asOfDate })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.overdueTenants')}
                value={String(data.uncollected.overdueTenantCount)}
                caption={t('reports:management.kpis.acrossBuildings', {
                  count: data.uncollected.buildings.length,
                })}
              />
            </Grid>
          </Grid>

          <PortfolioShareStrip
            buildings={data.uncollected.buildings}
            grandTotalCents={data.uncollected.grandTotalCents}
            formatMoney={formatMoney}
            onSelectBuilding={data.uncollected.buildings.length > 1 ? scrollToBuilding : undefined}
          />

          {visibleUncollectedGroups.length >= 2 ? (
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button
                size="small"
                variant="text"
                startIcon={<UnfoldMoreIcon fontSize="small" />}
                onClick={() =>
                  setAllBuildingsExpanded(
                    'uncollected-accrual',
                    visibleUncollectedGroups.map((v) => v.group.buildingId),
                    true,
                  )
                }
              >
                {t('reports:management.buildingSummary.expandAll')}
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<UnfoldLessIcon fontSize="small" />}
                onClick={() =>
                  setAllBuildingsExpanded(
                    'uncollected-accrual',
                    visibleUncollectedGroups.map((v) => v.group.buildingId),
                    false,
                  )
                }
              >
                {t('reports:management.buildingSummary.collapseAll')}
              </Button>
            </Stack>
          ) : null}

          {visibleUncollectedGroups.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('reports:management.empty.uncollected')}
              </Typography>
            </Paper>
          ) : (
            visibleUncollectedGroups.map(({ group, filteredRows }, idx) => (
              <CollapsibleBuildingSection
                key={group.buildingId}
                buildingId={group.buildingId}
                buildingName={group.buildingName}
                buildingCode={group.buildingCode}
                expanded={isBuildingExpanded(
                  'uncollected-accrual',
                  group.buildingId,
                  idx,
                  visibleUncollectedGroups.length,
                )}
                onToggle={() =>
                  toggleBuildingExpanded(
                    'uncollected-accrual',
                    group.buildingId,
                    idx,
                    visibleUncollectedGroups.length,
                  )
                }
                countLabel={t('reports:management.buildingSummary.tenantsCount', {
                  count: filteredRows.length,
                })}
                headerRight={
                  <>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      {t('reports:management.buildingSummary.unpaidLabel')}:{' '}
                      <Typography
                        component="strong"
                        variant="body2"
                        color="warning.main"
                        sx={{ fontWeight: 700 }}
                      >
                        {formatMoney(group.unpaidCents)}
                      </Typography>
                    </Typography>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      {t('reports:management.buildingSummary.litigationLabel')}:{' '}
                      <Typography
                        component="strong"
                        variant="body2"
                        color={group.underLitigationCents > 0 ? 'error.main' : 'text.secondary'}
                        sx={{ fontWeight: 700 }}
                      >
                        {formatMoney(group.underLitigationCents)}
                      </Typography>
                    </Typography>
                    <Chip
                      size="small"
                      color="primary"
                      variant="outlined"
                      label={t('reports:management.buildingSummary.totalLabel', {
                        amount: formatMoney(group.totalCents),
                      })}
                      className="tabular-nums"
                    />
                  </>
                }
              >
                <DataTable
                  data={filteredRows}
                  columns={uncollectedColumns}
                  loading={reportQuery.isLoading}
                  fetching={reportQuery.isFetching}
                  onRowClick={(row) => {
                    setConfirmedPayment(null);
                    drawerStack.openRoot('lease', row.leaseId);
                  }}
                  getRowAriaLabel={(row) => row.leaseNumber}
                />
              </CollapsibleBuildingSection>
            ))
          )}
        </Stack>
      ) : null}

      {/* TAB 2: RENT COLLECTED */}
      {data && kind === 'rent-collected' ? (
        <Stack spacing={2.5}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.rentCollected')}
                value={formatMoney(data.collected.totalRentCollectedCents)}
                tone="success"
                caption={t('reports:management.kpis.rentEntriesCount', {
                  count: collectedSummaryMeta.rentEntryCount,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.guaranteeDeposit')}
                value={formatMoney(data.collected.totalGuaranteeCents)}
                tone="default"
                caption={t('reports:management.kpis.depositEntriesCount', {
                  count: collectedSummaryMeta.depositEntryCount,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.totalCollected')}
                value={formatMoney(data.collected.grandTotalCents)}
                tone="primary"
                caption={t('reports:management.kpis.dateWindowCaption', {
                  from: data.collectedFromDate,
                  to: data.collectedToDate,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.entriesCount')}
                value={String(data.collected.entryCount)}
                caption={t('reports:management.kpis.buildingScopeActive', {
                  name: collectedSummaryMeta.scopeName,
                })}
              />
            </Grid>
          </Grid>

          <CollectedChannelStrip
            bankBreakdown={data.collected.bankBreakdown}
            rentCollectedCents={data.collected.totalRentCollectedCents}
            guaranteeCents={data.collected.totalGuaranteeCents}
            grandTotalCents={data.collected.grandTotalCents}
            formatMoney={formatMoney}
          />

          {data.collected.bankBreakdown.length > 0 ? (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {t('reports:management.bankSummary.title')}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mb: 1.5 }}
              >
                {t('reports:management.bankSummary.subtitle')}
              </Typography>
              <Grid container spacing={1.5}>
                {data.collected.bankBreakdown.map((b) => {
                  const isMethod = ['CASH', 'BANK_TRANSFER', 'CHECK', 'MOBILE_MONEY'].includes(
                    b.bankName,
                  );
                  return (
                    <Grid key={b.bankName} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                      <Paper variant="outlined" sx={{ p: 1.75, bgcolor: 'background.default' }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.75 }}>
                          {!isMethod ? <BankIcon bankName={b.bankName} size={22} /> : null}
                          <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
                            {isMethod
                              ? t(`common:status.${b.bankName}`, { defaultValue: b.bankName })
                              : b.bankName}
                          </Typography>
                        </Stack>
                        <Typography
                          variant="h6"
                          color="primary.main"
                          sx={{ fontWeight: 700 }}
                          className="tabular-nums"
                        >
                          {formatMoney(b.totalCents)}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', mt: 0.25 }}
                          className="tabular-nums"
                        >
                          {t('reports:management.bankSummary.entries', { count: b.paymentCount })} ·{' '}
                          {t('reports:management.bankSummary.rentLabel', {
                            amount: formatMoney(b.rentCollectedCents),
                          })}
                        </Typography>
                        {b.guaranteeCents > 0 ? (
                          <Typography
                            variant="caption"
                            color="info.main"
                            sx={{ display: 'block', fontWeight: 600 }}
                            className="tabular-nums"
                          >
                            {t('reports:management.bankSummary.guaranteeLabel', {
                              amount: formatMoney(b.guaranteeCents),
                            })}
                          </Typography>
                        ) : null}
                      </Paper>
                    </Grid>
                  );
                })}
              </Grid>
            </Paper>
          ) : null}

          {visibleCollectedGroups.length >= 2 ? (
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button
                size="small"
                variant="text"
                startIcon={<UnfoldMoreIcon fontSize="small" />}
                onClick={() =>
                  setAllBuildingsExpanded(
                    'rent-collected',
                    visibleCollectedGroups.map((g) => g.buildingId),
                    true,
                  )
                }
              >
                {t('reports:management.buildingSummary.expandAll')}
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<UnfoldLessIcon fontSize="small" />}
                onClick={() =>
                  setAllBuildingsExpanded(
                    'rent-collected',
                    visibleCollectedGroups.map((g) => g.buildingId),
                    false,
                  )
                }
              >
                {t('reports:management.buildingSummary.collapseAll')}
              </Button>
            </Stack>
          ) : null}

          {visibleCollectedGroups.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('reports:management.empty.collected')}
              </Typography>
            </Paper>
          ) : (
            visibleCollectedGroups.map((group, idx) => (
              <CollapsibleBuildingSection
                key={group.buildingId}
                buildingId={group.buildingId}
                buildingName={group.buildingName}
                buildingCode={group.buildingCode}
                expanded={isBuildingExpanded(
                  'rent-collected',
                  group.buildingId,
                  idx,
                  visibleCollectedGroups.length,
                )}
                onToggle={() =>
                  toggleBuildingExpanded(
                    'rent-collected',
                    group.buildingId,
                    idx,
                    visibleCollectedGroups.length,
                  )
                }
                countLabel={t('reports:management.buildingSummary.entriesCount', {
                  count: group.entryCount,
                })}
                headerRight={
                  <>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      {t('reports:management.columns.rentCollected')}:{' '}
                      <Typography
                        component="strong"
                        variant="body2"
                        color="success.main"
                        sx={{ fontWeight: 700 }}
                      >
                        {formatMoney(group.rentCollectedCents)}
                      </Typography>
                    </Typography>
                    {group.guaranteeCents > 0 ? (
                      <Typography variant="body2" color="text.secondary" className="tabular-nums">
                        {t('reports:management.columns.guaranteeDeposit')}:{' '}
                        <Typography
                          component="strong"
                          variant="body2"
                          color="info.main"
                          sx={{ fontWeight: 700 }}
                        >
                          {formatMoney(group.guaranteeCents)}
                        </Typography>
                      </Typography>
                    ) : null}
                    <Chip
                      size="small"
                      color="primary"
                      variant="outlined"
                      label={t('reports:management.buildingSummary.totalLabel', {
                        amount: formatMoney(group.totalCents),
                      })}
                      className="tabular-nums"
                    />
                  </>
                }
              >
                <DataTable
                  data={group.rows}
                  columns={collectedColumns}
                  loading={reportQuery.isLoading}
                  fetching={reportQuery.isFetching}
                  toolbarExtra={
                    <Typography variant="caption" color="text.secondary">
                      {t('reports:management.hints.collectedRow')}
                    </Typography>
                  }
                  onRowClick={(row) => {
                    setConfirmedPayment(null);
                    drawerStack.openRoot('payment', row.paymentId);
                  }}
                  getRowAriaLabel={(row) => row.entryNumber}
                />
              </CollapsibleBuildingSection>
            ))
          )}
        </Stack>
      ) : null}

      {/* TAB 3: EXPECTED VS. COLLECTED */}
      {data && kind === 'expected-vs-collected' ? (
        <Stack spacing={2.5}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.expectedTotal')}
                value={formatMoney(data.expected.totalExpectedCents)}
                tone="default"
                caption={t('reports:management.kpis.dueInTargetMonth', {
                  month: data.expectedMonth,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.collectedAmount')}
                value={formatMoney(data.expected.totalCollectedCents)}
                tone="success"
                caption={t('reports:management.kpis.settledFraction', {
                  collected: data.expected.collectedCount,
                  total: data.expected.totalCount,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.remainingBalance')}
                value={formatMoney(data.expected.totalRemainingCents)}
                tone={data.expected.totalRemainingCents > 0 ? 'warning' : 'success'}
                caption={t('reports:management.kpis.awaitingPaymentCount', {
                  count: expectedCounts.pending,
                })}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={t('reports:management.kpis.collectionRate')}
                value={
                  data.expected.collectionRatePercent !== null
                    ? `${data.expected.collectionRatePercent}%`
                    : '—'
                }
                tone="primary"
                caption={t('reports:management.kpis.monthlyTargetHint')}
              />
            </Grid>
          </Grid>

          <ExpectedProgressStrip
            buildings={visibleExpectedGroups.map((v) => v.group)}
            totalExpectedCents={data.expected.totalExpectedCents}
            totalCollectedCents={data.expected.totalCollectedCents}
            totalRemainingCents={data.expected.totalRemainingCents}
            collectionRatePercent={data.expected.collectionRatePercent}
            formatMoney={formatMoney}
            onExpandAll={() =>
              setAllBuildingsExpanded(
                'expected-vs-collected',
                visibleExpectedGroups.map((v) => v.group.buildingId),
                true,
              )
            }
            onCollapseAll={() =>
              setAllBuildingsExpanded(
                'expected-vs-collected',
                visibleExpectedGroups.map((v) => v.group.buildingId),
                false,
              )
            }
          />

          {data.expected.totalExpectedCents <= 0 && visibleExpectedGroups.length >= 2 ? (
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button
                size="small"
                variant="text"
                startIcon={<UnfoldMoreIcon fontSize="small" />}
                onClick={() =>
                  setAllBuildingsExpanded(
                    'expected-vs-collected',
                    visibleExpectedGroups.map((v) => v.group.buildingId),
                    true,
                  )
                }
              >
                {t('reports:management.buildingSummary.expandAll')}
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<UnfoldLessIcon fontSize="small" />}
                onClick={() =>
                  setAllBuildingsExpanded(
                    'expected-vs-collected',
                    visibleExpectedGroups.map((v) => v.group.buildingId),
                    false,
                  )
                }
              >
                {t('reports:management.buildingSummary.collapseAll')}
              </Button>
            </Stack>
          ) : null}

          {visibleExpectedGroups.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('reports:management.empty.expected')}
              </Typography>
            </Paper>
          ) : (
            visibleExpectedGroups.map(({ group, filteredRows }, idx) => (
              <CollapsibleBuildingSection
                key={group.buildingId}
                buildingId={group.buildingId}
                buildingName={group.buildingName}
                buildingCode={group.buildingCode}
                expanded={isBuildingExpanded(
                  'expected-vs-collected',
                  group.buildingId,
                  idx,
                  visibleExpectedGroups.length,
                )}
                onToggle={() =>
                  toggleBuildingExpanded(
                    'expected-vs-collected',
                    group.buildingId,
                    idx,
                    visibleExpectedGroups.length,
                  )
                }
                countLabel={t('reports:management.buildingSummary.tenantsCount', {
                  count: filteredRows.length,
                })}
                headerRight={
                  <>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      {t('reports:management.columns.expectedTotal')}:{' '}
                      <Typography component="strong" variant="body2" sx={{ fontWeight: 700 }}>
                        {formatMoney(group.expectedTotalCents)}
                      </Typography>
                    </Typography>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      {t('reports:management.columns.collected')}:{' '}
                      <Typography
                        component="strong"
                        variant="body2"
                        color="success.main"
                        sx={{ fontWeight: 700 }}
                      >
                        {formatMoney(group.collectedCents)}
                      </Typography>
                    </Typography>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      {t('reports:management.columns.remaining')}:{' '}
                      <Typography
                        component="strong"
                        variant="body2"
                        color={
                          group.remainingUncollectedCents > 0 ? 'warning.main' : 'text.secondary'
                        }
                        sx={{ fontWeight: 700 }}
                      >
                        {formatMoney(group.remainingUncollectedCents)}
                      </Typography>
                    </Typography>
                    {group.collectionRatePercent !== null ? (
                      <Chip
                        size="small"
                        color="primary"
                        variant="outlined"
                        label={t('reports:management.buildingSummary.collectionRate', {
                          rate: group.collectionRatePercent,
                        })}
                        className="tabular-nums"
                      />
                    ) : null}
                  </>
                }
              >
                <DataTable
                  data={filteredRows}
                  columns={expectedColumns}
                  loading={reportQuery.isLoading}
                  fetching={reportQuery.isFetching}
                  toolbarExtra={
                    <Typography variant="caption" color="text.secondary">
                      {t('reports:management.hints.expectedRow')}
                    </Typography>
                  }
                  getRowTone={(row) => (row.status === 'PAID' ? 'success' : 'default')}
                  onRowClick={(row) => {
                    setConfirmedPayment(null);
                    drawerStack.openRoot('charge', row.chargeId);
                  }}
                  getRowAriaLabel={(row) => row.leaseNumber}
                />
              </CollapsibleBuildingSection>
            ))
          )}
        </Stack>
      ) : null}

      <ChargeDetailsHost
        chargeId={drawerStack.activeChargeId}
        canEdit={canManage}
        canReverse={canManage}
        confirmedPayment={confirmedPayment}
        onClose={() => {
          setConfirmedPayment(null);
          drawerStack.closeAll();
        }}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshAll}
        onViewLease={(leaseId) => drawerStack.pushTarget('lease', leaseId)}
        onInspectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
        onPayCharge={(ch) => openPaymentForCharge(ch)}
      />

      <PaymentDetailsHost
        paymentId={drawerStack.activePaymentId}
        canReverse={canManage}
        onClose={() => {
          setConfirmedPayment(null);
          drawerStack.closeAll();
        }}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshAll}
        onViewInvoice={(chargeId) => drawerStack.pushTarget('charge', chargeId)}
        onViewLease={(leaseId) => drawerStack.pushTarget('lease', leaseId)}
        onSelectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
      />

      <LeaseDetailsHost
        leaseId={drawerStack.activeLeaseId}
        canManage={canManage}
        onClose={() => {
          setConfirmedPayment(null);
          drawerStack.closeAll();
        }}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshAll}
        onInspectCharge={(ch) => {
          setConfirmedPayment(null);
          drawerStack.pushTarget('charge', ch.id);
        }}
        onInspectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
        onPayCharge={(ch) => openPaymentForCharge(ch)}
      />

      <RecordPaymentDialog
        open={paymentDialogOpen}
        charges={paymentCharges}
        initialPreset={paymentPreset}
        onClose={() => {
          setPaymentDialogOpen(false);
          setPaymentPreset(null);
        }}
        onSaved={async (createdPayment) => {
          if (createdPayment?.chargeId) {
            setConfirmedPayment(createdPayment);
            drawerStack.openRoot('charge', createdPayment.chargeId);
          }
          await refreshAll();
        }}
      />
    </Stack>
  );
}
