import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import {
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
  ExportResultBanner,
  PageHeader,
  PrintLanguageMenuButton,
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
import {
  type ExportedFileNotice,
  printPdfViaDesktop,
  saveExportedDocumentViaDesktop,
} from '../utils/desktop-files.ts';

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

interface KpiBox {
  label: string;
  value: string;
  sublabel?: string;
  color?: 'default' | 'primary' | 'success' | 'warning' | 'error';
}

function ManagementKpiStrip({ cards }: { cards: KpiBox[] }) {
  return (
    <Grid container spacing={2}>
      {cards.map((card) => (
        <Grid key={card.label} size={{ xs: 12, sm: 6, lg: 3 }}>
          <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {card.label}
            </Typography>
            <Typography
              variant="h5"
              color={
                card.color === 'default' || !card.color ? 'text.primary' : `${card.color}.main`
              }
              sx={{ fontWeight: 700, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}
            >
              {card.value}
            </Typography>
            {card.sublabel ? (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.25 }}
              >
                {card.sublabel}
              </Typography>
            ) : null}
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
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

  const [busy, setBusy] = useState<'excel' | 'word' | 'pdf' | null>(null);
  const [lastFile, setLastFile] = useState<ExportedFileNotice | null>(null);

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
      const saved = await saveExportedDocumentViaDesktop(res, 'excel', showToast, {
        successMessage: t('reports:toasts.exportedExcel', { fileName: res.fileName }),
      });
      if (saved) {
        setLastFile({
          fileName: saved.fileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          kind: 'excel',
        });
      }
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
      const saved = await saveExportedDocumentViaDesktop(res, 'word', showToast, {
        successMessage: t('reports:management.exports.exportedWordToast', {
          fileName: res.fileName,
        }),
      });
      if (saved) {
        setLastFile({
          fileName: saved.fileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          kind: 'word',
        });
      }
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
      const saved = await printPdfViaDesktop(payload, showToast);
      if (saved) {
        setLastFile({
          fileName: saved.fileName,
          filePath: saved.filePath,
          sizeBytes: saved.sizeBytes,
          kind: 'pdf',
        });
      }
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

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('reports:management.title')}
        subtitle={t('reports:management.subtitle')}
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

      <ExportResultBanner file={lastFile} onDismiss={() => setLastFile(null)} />

      <Tabs
        value={kind}
        onChange={(_e, next: ManagementReportKind) => setKind(next)}
        variant="scrollable"
        scrollButtons="auto"
      >
        <Tab value="uncollected-accrual" label={t('reports:management.tabs.uncollected')} />
        <Tab value="rent-collected" label={t('reports:management.tabs.collected')} />
        <Tab value="expected-vs-collected" label={t('reports:management.tabs.expected')} />
      </Tabs>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          <Grid container spacing={2} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                select
                fullWidth
                size="small"
                label={t('reports:management.filters.building')}
                value={buildingId}
                onChange={(e) => setBuildingId(e.target.value)}
              >
                <MenuItem value="">{t('reports:management.filters.allBuildings')}</MenuItem>
                {(data?.availableBuildings ?? []).map((b) => (
                  <MenuItem key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {kind === 'uncollected-accrual' ? (
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="date"
                  label={t('reports:management.filters.asOfDate')}
                  value={asOfDate}
                  onChange={(e) => {
                    if (e.target.value) setAsOfDate(e.target.value);
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
            ) : null}

            {kind === 'rent-collected' ? (
              <>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="date"
                    label={t('reports:management.filters.fromDate')}
                    value={fromDate}
                    onChange={(e) => {
                      if (e.target.value) setFromDate(e.target.value);
                    }}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="date"
                    label={t('reports:management.filters.toDate')}
                    value={toDate}
                    onChange={(e) => {
                      if (e.target.value) setToDate(e.target.value);
                    }}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label={t('reports:management.filters.bank')}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  >
                    <MenuItem value="">{t('reports:management.filters.allBanks')}</MenuItem>
                    {bankOptions.map((name) => (
                      <MenuItem key={name} value={name}>
                        {name}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </>
            ) : null}

            {kind === 'expected-vs-collected' ? (
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="month"
                  label={t('reports:management.filters.targetMonth')}
                  value={expectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setExpectedMonth(e.target.value);
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Grid>
            ) : null}
          </Grid>

          {kind === 'uncollected-accrual' ? (
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
              {(
                [
                  ['all', t('reports:management.filters.statusAll')],
                  ['unpaid', t('reports:management.filters.statusUnpaid')],
                  ['litigation', t('reports:management.filters.statusLitigation')],
                ] as const
              ).map(([key, label]) => (
                <Chip
                  key={key}
                  size="small"
                  clickable
                  color={uncollectedFilter === key ? 'primary' : 'default'}
                  variant={uncollectedFilter === key ? 'filled' : 'outlined'}
                  label={label}
                  onClick={() => setUncollectedFilter(key)}
                />
              ))}
            </Stack>
          ) : null}

          {kind === 'rent-collected' ? (
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={t('reports:management.filters.thisMonth')}
                onClick={() => {
                  setFromDate(`${currentMonth}-01`);
                  setToDate(todayIso);
                }}
              />
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={t('reports:management.filters.last15Days')}
                onClick={() => {
                  setFromDate(addUtcDaysIso(todayIso, -15));
                  setToDate(todayIso);
                }}
              />
              <Chip
                size="small"
                clickable
                variant="outlined"
                label={t('reports:management.filters.last30Days')}
                onClick={() => {
                  setFromDate(addUtcDaysIso(todayIso, -30));
                  setToDate(todayIso);
                }}
              />
            </Stack>
          ) : null}

          {kind === 'expected-vs-collected' ? (
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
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
                  ['all', t('reports:management.filters.statusAll')],
                  ['pending', t('reports:management.filters.statusPending')],
                  ['collected', t('reports:management.filters.statusCollected')],
                ] as const
              ).map(([key, label]) => (
                <Chip
                  key={key}
                  size="small"
                  clickable
                  color={expectedFilter === key ? 'primary' : 'default'}
                  variant={expectedFilter === key ? 'filled' : 'outlined'}
                  label={label}
                  onClick={() => setExpectedFilter(key)}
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

      {data && kind === 'uncollected-accrual' ? (
        <Stack spacing={2.5}>
          <ManagementKpiStrip
            cards={[
              {
                label: t('reports:management.kpis.unpaid'),
                value: formatMoney(data.uncollected.totalUnpaidCents),
                color: 'warning',
              },
              {
                label: t('reports:management.kpis.underLitigation'),
                value: formatMoney(data.uncollected.totalUnderLitigationCents),
                sublabel: t('reports:management.kpis.litigationCount', {
                  count: data.uncollected.litigationCount,
                }),
                color: 'error',
              },
              {
                label: t('reports:management.kpis.totalUncollected'),
                value: formatMoney(data.uncollected.grandTotalCents),
                color: 'primary',
              },
              {
                label: t('reports:management.kpis.overdueTenants'),
                value: String(data.uncollected.overdueTenantCount),
              },
            ]}
          />

          {data.uncollected.buildings.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('reports:management.empty.uncollected')}
              </Typography>
            </Paper>
          ) : (
            data.uncollected.buildings.map((group) => {
              const filteredRows = group.rows.filter((r) =>
                uncollectedFilter === 'unpaid'
                  ? !r.isUnderLitigation
                  : uncollectedFilter === 'litigation'
                    ? r.isUnderLitigation
                    : true,
              );
              if (filteredRows.length === 0) return null;
              return (
                <Paper key={group.buildingId} variant="outlined" sx={{ p: 2 }}>
                  <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{
                      mb: 1.5,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                    }}
                    useFlexGap
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        {group.buildingName}
                      </Typography>
                      <Chip size="small" label={group.buildingCode} variant="outlined" />
                      <Chip
                        size="small"
                        label={t('reports:management.buildingSummary.tenantsCount', {
                          count: filteredRows.length,
                        })}
                        variant="outlined"
                      />
                    </Stack>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                      <Chip
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={`${t('reports:management.columns.unpaid')}: ${formatMoney(group.unpaidCents)}`}
                      />
                      <Chip
                        size="small"
                        color="error"
                        variant="outlined"
                        label={`${t('reports:management.columns.underLitigation')}: ${formatMoney(group.underLitigationCents)}`}
                      />
                      <Chip
                        size="small"
                        color="primary"
                        label={`${t('reports:management.columns.total')}: ${formatMoney(group.totalCents)}`}
                      />
                    </Stack>
                  </Stack>
                  <DataTable
                    data={filteredRows}
                    columns={uncollectedColumns}
                    loading={reportQuery.isLoading}
                    fetching={reportQuery.isFetching}
                  />
                </Paper>
              );
            })
          )}
        </Stack>
      ) : null}

      {data && kind === 'rent-collected' ? (
        <Stack spacing={2.5}>
          <ManagementKpiStrip
            cards={[
              {
                label: t('reports:management.kpis.rentCollected'),
                value: formatMoney(data.collected.totalRentCollectedCents),
                color: 'success',
              },
              {
                label: t('reports:management.kpis.guaranteeDeposit'),
                value: formatMoney(data.collected.totalGuaranteeCents),
                color: 'primary',
              },
              {
                label: t('reports:management.kpis.totalCollected'),
                value: formatMoney(data.collected.grandTotalCents),
                color: 'success',
              },
              {
                label: t('reports:management.kpis.entriesCount'),
                value: String(data.collected.entryCount),
              },
            ]}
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
                      <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.default' }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.75 }}>
                          {!isMethod ? <BankIcon bankName={b.bankName} size={22} /> : null}
                          <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
                            {isMethod
                              ? t(`common:status.${b.bankName}`, { defaultValue: b.bankName })
                              : b.bankName}
                          </Typography>
                        </Stack>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                          {formatMoney(b.totalCents)}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block' }}
                        >
                          {t('reports:management.bankSummary.entries', { count: b.paymentCount })} ·{' '}
                          {t('reports:management.bankSummary.rentLabel', {
                            amount: formatMoney(b.rentCollectedCents),
                          })}
                        </Typography>
                        {b.guaranteeCents > 0 ? (
                          <Typography variant="caption" color="info.main" sx={{ display: 'block' }}>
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

          {data.collected.buildings.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('reports:management.empty.collected')}
              </Typography>
            </Paper>
          ) : (
            data.collected.buildings.map((group) => (
              <Paper key={group.buildingId} variant="outlined" sx={{ p: 2 }}>
                <Stack
                  direction="row"
                  spacing={1.5}
                  sx={{
                    mb: 1.5,
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                  useFlexGap
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="h6" sx={{ fontWeight: 700 }}>
                      {group.buildingName}
                    </Typography>
                    <Chip size="small" label={group.buildingCode} variant="outlined" />
                    <Chip
                      size="small"
                      label={t('reports:management.buildingSummary.entriesCount', {
                        count: group.entryCount,
                      })}
                      variant="outlined"
                    />
                  </Stack>
                  <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                    <Chip
                      size="small"
                      color="success"
                      variant="outlined"
                      label={`${t('reports:management.columns.rentCollected')}: ${formatMoney(group.rentCollectedCents)}`}
                    />
                    {group.guaranteeCents > 0 ? (
                      <Chip
                        size="small"
                        color="info"
                        variant="outlined"
                        label={`${t('reports:management.columns.guaranteeDeposit')}: ${formatMoney(group.guaranteeCents)}`}
                      />
                    ) : null}
                    <Chip
                      size="small"
                      color="primary"
                      label={`${t('reports:management.columns.total')}: ${formatMoney(group.totalCents)}`}
                    />
                  </Stack>
                </Stack>
                <DataTable
                  data={group.rows}
                  columns={collectedColumns}
                  loading={reportQuery.isLoading}
                  fetching={reportQuery.isFetching}
                  onRowClick={(row) => {
                    setConfirmedPayment(null);
                    drawerStack.openRoot('payment', row.paymentId);
                  }}
                  getRowAriaLabel={(row) => row.entryNumber}
                />
              </Paper>
            ))
          )}
        </Stack>
      ) : null}

      {data && kind === 'expected-vs-collected' ? (
        <Stack spacing={2.5}>
          <ManagementKpiStrip
            cards={[
              {
                label: t('reports:management.kpis.expectedTotal'),
                value: formatMoney(data.expected.totalExpectedCents),
                color: 'primary',
              },
              {
                label: t('reports:management.kpis.collectedAmount'),
                value: formatMoney(data.expected.totalCollectedCents),
                sublabel: t('reports:management.kpis.settledFraction', {
                  collected: data.expected.collectedCount,
                  total: data.expected.totalCount,
                }),
                color: 'success',
              },
              {
                label: t('reports:management.kpis.remainingBalance'),
                value: formatMoney(data.expected.totalRemainingCents),
                color: data.expected.totalRemainingCents > 0 ? 'warning' : 'success',
              },
              {
                label: t('reports:management.kpis.collectionRate'),
                value:
                  data.expected.collectionRatePercent !== null
                    ? `${data.expected.collectionRatePercent}%`
                    : '—',
                color: 'primary',
              },
            ]}
          />

          {data.expected.buildings.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                {t('reports:management.empty.expected')}
              </Typography>
            </Paper>
          ) : (
            data.expected.buildings.map((group) => {
              const filteredRows = group.rows.filter((r) =>
                expectedFilter === 'pending'
                  ? r.remainingUncollectedCents > 0
                  : expectedFilter === 'collected'
                    ? r.remainingUncollectedCents === 0 && r.collectedCents > 0
                    : true,
              );
              if (filteredRows.length === 0) return null;
              return (
                <Paper key={group.buildingId} variant="outlined" sx={{ p: 2 }}>
                  <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{
                      mb: 1.5,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                    }}
                    useFlexGap
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        {group.buildingName}
                      </Typography>
                      <Chip size="small" label={group.buildingCode} variant="outlined" />
                      {group.collectionRatePercent !== null ? (
                        <Chip
                          size="small"
                          color="primary"
                          variant="outlined"
                          label={t('reports:management.buildingSummary.collectionRate', {
                            rate: group.collectionRatePercent,
                          })}
                        />
                      ) : null}
                    </Stack>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                      <Chip
                        size="small"
                        color="primary"
                        variant="outlined"
                        label={`${t('reports:management.columns.expectedTotal')}: ${formatMoney(group.expectedTotalCents)}`}
                      />
                      <Chip
                        size="small"
                        color="success"
                        variant="outlined"
                        label={`${t('reports:management.columns.collected')}: ${formatMoney(group.collectedCents)}`}
                      />
                      <Chip
                        size="small"
                        color="warning"
                        label={`${t('reports:management.columns.remaining')}: ${formatMoney(group.remainingUncollectedCents)}`}
                      />
                    </Stack>
                  </Stack>
                  <DataTable
                    data={filteredRows}
                    columns={expectedColumns}
                    loading={reportQuery.isLoading}
                    fetching={reportQuery.isFetching}
                  />
                </Paper>
              );
            })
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
