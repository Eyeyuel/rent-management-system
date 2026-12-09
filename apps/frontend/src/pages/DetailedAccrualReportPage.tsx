import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import {
  Box,
  Button,
  Chip,
  FormControlLabel,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  alpha,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import type {
  AccrualCalendarMode,
  AccrualLitigationScope,
  AccrualSortKey,
  AppLanguage,
  DetailedAccrualBuildingGroup,
  DetailedAccrualRow,
  PaymentEntryRecord,
  RentChargeRecord,
} from '@rent/shared-types';
import {
  formatCalendarDateRange,
  formatDualCalendarDate,
  formatEthiopicCompactDate,
  formatFloorShortCode,
} from '@rent/shared-utils';
import type { DetailedAccrualFilterInput } from '@rent/shared-validation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EmptyState,
  ErrorState,
  ExportResultBanner,
  PageHeader,
  PrintLanguageMenuButton,
  StatCard,
  useToast,
} from '../components/index.ts';
import { ChargeDetailsHost } from '../features/finance/ChargeDetailsHost.tsx';
import { RecordPaymentDialog } from '../features/finance/RecordPaymentDialog.tsx';
import {
  type PaymentDialogPreset,
  buildChargePaymentPreset,
} from '../features/finance/payment-preset.ts';
import { LeaseDetailsHost } from '../features/tenants/LeaseDetailsHost.tsx';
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

function RangeCell({
  startIso,
  endIso,
  mode,
}: {
  startIso: string;
  endIso: string;
  mode: AccrualCalendarMode;
}) {
  const formatted = formatCalendarDateRange(startIso, endIso, mode);
  return (
    <Box sx={{ whiteSpace: 'nowrap' }}>
      <Typography variant="body2" sx={{ fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
        {formatted.primary}
      </Typography>
      {formatted.secondary ? (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}
        >
          {formatted.secondary}
        </Typography>
      ) : null}
    </Box>
  );
}

export function DetailedAccrualReportPage() {
  const { t, i18n } = useTranslation(['reports', 'tenants', 'finance', 'common']);
  const { showToast } = useToast();
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();

  const currentUser = useAppStore((s) => s.currentUser);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const canManage = hasRole(currentUser?.role, ['ADMIN', 'ACCOUNTANT']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';

  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [buildingId, setBuildingId] = useState<string>(() => activeBuildingId ?? '');
  const [asOfDate, setAsOfDate] = useState<string>(todayIso);
  const [floorFilter, setFloorFilter] = useState<string>('');
  const [litigationScope, setLitigationScope] = useState<AccrualLitigationScope>('all');
  const [minDaysOverdue, setMinDaysOverdue] = useState<number>(0);
  const [calendarMode, setCalendarMode] = useState<AccrualCalendarMode>('ec');
  const [sortBy, setSortBy] = useState<AccrualSortKey>('daysOverdueDesc');
  const [includeServiceChargeInAccrual, setIncludeServiceChargeInAccrual] =
    useState<boolean>(false);
  const [capAccrualAtUnpaidTotal, setCapAccrualAtUnpaidTotal] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  useEffect(() => {
    setBuildingId(activeBuildingId ?? '');
    setFloorFilter('');
  }, [activeBuildingId]);

  const [busy, setBusy] = useState<'excel' | 'word' | 'pdf' | null>(null);
  const [lastFile, setLastFile] = useState<ExportedFileNotice | null>(null);

  const [inspectLeaseId, setInspectLeaseId] = useState<string | null>(null);
  const [inspectChargeId, setInspectChargeId] = useState<string | null>(null);
  const [returnChargeId, setReturnChargeId] = useState<string | null>(null);
  const [confirmedPayment, setConfirmedPayment] = useState<PaymentEntryRecord | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentCharges, setPaymentCharges] = useState<RentChargeRecord[]>([]);
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(null);

  const filterInput = useMemo<DetailedAccrualFilterInput>(() => {
    const parsedFloor =
      floorFilter !== '' && !Number.isNaN(Number(floorFilter)) ? Number(floorFilter) : undefined;
    return {
      asOfDate,
      buildingId: buildingId || undefined,
      floor: parsedFloor,
      litigationScope,
      minDaysOverdue,
      includeServiceChargeInAccrual,
      capAccrualAtUnpaidTotal,
      calendarMode,
      sortBy,
    };
  }, [
    asOfDate,
    buildingId,
    calendarMode,
    capAccrualAtUnpaidTotal,
    floorFilter,
    includeServiceChargeInAccrual,
    litigationScope,
    minDaysOverdue,
    sortBy,
  ]);

  const query = useQuery({
    queryKey: queryKeys.detailedAccrual(filterInput),
    queryFn: () => reportsService.getDetailedAccrual(filterInput),
    placeholderData: keepPreviousData,
  });

  const refreshAll = useCallback(async () => {
    await Promise.all([
      invalidateFinanceGraph(queryClient),
      invalidateLeasingGraph(queryClient),
      queryClient.invalidateQueries({ queryKey: ['reports', 'detailed-accrual'] }),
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
      const res = await reportsService.exportDetailedAccrualExcel(filterInput, lang);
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
      const res = await reportsService.exportDetailedAccrualWord(filterInput, lang);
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
      const payload = await reportsService.exportDetailedAccrualPdfHtml(filterInput, lang);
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

  const resetFilters = () => {
    setBuildingId(activeBuildingId ?? '');
    setAsOfDate(todayIso);
    setFloorFilter('');
    setLitigationScope('all');
    setMinDaysOverdue(0);
    setCalendarMode('ec');
    setSortBy('daysOverdueDesc');
    setIncludeServiceChargeInAccrual(false);
    setCapAccrualAtUnpaidTotal(true);
    setSearchTerm('');
  };

  const data = query.data;
  const asOfDual = formatDualCalendarDate(asOfDate, dualLocale);
  const asOfCompactEc = formatEthiopicCompactDate(asOfDate);
  const subtitleDate = asOfDual.ec ? `${asOfDual.gc} (${asOfDual.ec})` : asOfDate;

  const filteredBuildings = useMemo<DetailedAccrualBuildingGroup[]>(() => {
    const rawBuildings = data?.buildings ?? [];
    const needle = searchTerm.trim().toLowerCase();
    if (!needle) return rawBuildings;

    return rawBuildings
      .map((group) => {
        const rows = group.rows.filter(
          (r) =>
            r.tenantName.toLowerCase().includes(needle) ||
            (r.tenantBrandName && r.tenantBrandName.toLowerCase().includes(needle)) ||
            r.roomNumber.toLowerCase().includes(needle) ||
            r.leaseNumber.toLowerCase().includes(needle) ||
            group.buildingName.toLowerCase().includes(needle),
        );
        if (rows.length === 0) return null;
        return {
          ...group,
          rows,
          rowCount: rows.length,
          litigationCount: rows.filter((r) => r.isUnderLitigation).length,
          totalAreaSqm: Math.round(rows.reduce((sum, r) => sum + (r.areaSqm ?? 0), 0) * 100) / 100,
          totalPricePerMonthCents: rows.reduce((sum, r) => sum + r.pricePerMonthCents, 0),
          totalServiceChargeCents: rows.reduce((sum, r) => sum + r.serviceChargeMonthlyCents, 0),
          totalAccrualCents: rows.reduce((sum, r) => sum + r.accrualCents, 0),
          totalNextInvoicesCents: rows.reduce((sum, r) => sum + r.nextInvoicesTotalCents, 0),
          totalUnearnedCents: rows.reduce((sum, r) => sum + r.unearnedBilledCents, 0),
        };
      })
      .filter((g): g is DetailedAccrualBuildingGroup => Boolean(g));
  }, [data?.buildings, searchTerm]);

  const visibleTotals = useMemo(() => {
    return filteredBuildings.reduce(
      (acc, g) => ({
        rowCount: acc.rowCount + g.rowCount,
        litigationCount: acc.litigationCount + g.litigationCount,
        totalAreaSqm: Math.round((acc.totalAreaSqm + g.totalAreaSqm) * 100) / 100,
        totalPricePerMonthCents: acc.totalPricePerMonthCents + g.totalPricePerMonthCents,
        totalServiceChargeCents: acc.totalServiceChargeCents + g.totalServiceChargeCents,
        totalAccrualCents: acc.totalAccrualCents + g.totalAccrualCents,
        totalNextInvoicesCents: acc.totalNextInvoicesCents + g.totalNextInvoicesCents,
        totalUnearnedCents: acc.totalUnearnedCents + g.totalUnearnedCents,
      }),
      {
        rowCount: 0,
        litigationCount: 0,
        totalAreaSqm: 0,
        totalPricePerMonthCents: 0,
        totalServiceChargeCents: 0,
        totalAccrualCents: 0,
        totalNextInvoicesCents: 0,
        totalUnearnedCents: 0,
      },
    );
  }, [filteredBuildings]);

  if (query.isError) {
    return (
      <ErrorState
        title={t('reports:loadError')}
        message={
          query.error instanceof Error ? query.error.message : t('common:states.somethingWentWrong')
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  const renderGroupTable = (group: DetailedAccrualBuildingGroup) => (
    <Paper key={group.buildingId} variant="outlined" sx={{ overflow: 'hidden' }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: 1,
          borderColor: 'divider',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
        useFlexGap
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {group.buildingName} ({group.buildingCode})
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            label={t('reports:detailedAccrual.buildingMeta', { count: group.rowCount })}
          />
          {group.litigationCount > 0 ? (
            <Chip
              size="small"
              color="error"
              variant="outlined"
              label={t('reports:detailedAccrual.litigationCount', {
                count: group.litigationCount,
              })}
            />
          ) : null}
        </Stack>
        <Stack
          direction="row"
          spacing={2}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Typography variant="body2" color="warning.main" sx={{ fontWeight: 700 }}>
            {t('reports:detailedAccrual.columns.accrual')}: {formatMoney(group.totalAccrualCents)}
          </Typography>
          <Typography variant="body2" color="info.main" sx={{ fontWeight: 700 }}>
            {t('reports:detailedAccrual.columns.totalPrice')}:{' '}
            {formatMoney(group.totalNextInvoicesCents)}
          </Typography>
        </Stack>
      </Stack>

      <TableContainer sx={{ overflowX: 'auto' }}>
        <Table size="small" stickyHeader aria-label={group.buildingName}>
          <TableHead>
            <TableRow>
              <TableCell
                colSpan={10}
                sx={(theme) => ({
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.22 : 0.1,
                  ),
                  color:
                    theme.palette.mode === 'dark'
                      ? theme.palette.primary.light
                      : theme.palette.primary.dark,
                  fontWeight: 700,
                  borderBottom: 1,
                  borderColor: 'divider',
                })}
              >
                {t('reports:detailedAccrual.groups.accrualLeft')}
              </TableCell>
              <TableCell
                colSpan={3}
                align="center"
                sx={(theme) => ({
                  bgcolor: alpha(
                    theme.palette.info.main,
                    theme.palette.mode === 'dark' ? 0.24 : 0.14,
                  ),
                  color:
                    theme.palette.mode === 'dark'
                      ? theme.palette.info.light
                      : theme.palette.info.dark,
                  fontWeight: 700,
                  borderLeft: 1,
                  borderBottom: 1,
                  borderColor: 'divider',
                })}
              >
                {t('reports:detailedAccrual.groups.nextInvoicesRight')}
              </TableCell>
            </TableRow>
            <TableRow>
              {[
                {
                  key: 'no',
                  label: t('reports:detailedAccrual.columns.no'),
                  align: 'right' as const,
                },
                {
                  key: 'tenant',
                  label: t('reports:detailedAccrual.columns.tenant'),
                  align: 'left' as const,
                },
                {
                  key: 'roomNo',
                  label: t('reports:detailedAccrual.columns.roomNo'),
                  align: 'left' as const,
                },
                {
                  key: 'sqmPrice',
                  label: t('reports:detailedAccrual.columns.sqmPrice'),
                  align: 'right' as const,
                },
                {
                  key: 'area',
                  label: t('reports:detailedAccrual.columns.area'),
                  align: 'right' as const,
                },
                {
                  key: 'pricePerMonth',
                  label: t('reports:detailedAccrual.columns.pricePerMonth'),
                  align: 'right' as const,
                },
                {
                  key: 'serviceCharge',
                  label: t('reports:detailedAccrual.columns.serviceCharge'),
                  align: 'right' as const,
                },
                {
                  key: 'contractPeriod',
                  label: t('reports:detailedAccrual.columns.contractPeriod'),
                  align: 'left' as const,
                },
                {
                  key: 'overdueBy',
                  label: t('reports:detailedAccrual.columns.overdueBy'),
                  align: 'right' as const,
                },
                {
                  key: 'accrual',
                  label: t('reports:detailedAccrual.columns.accrual'),
                  align: 'right' as const,
                },
                {
                  key: 'months',
                  label: t('reports:detailedAccrual.columns.months'),
                  align: 'right' as const,
                },
                {
                  key: 'paymentDuration',
                  label: t('reports:detailedAccrual.columns.paymentDuration'),
                  align: 'left' as const,
                },
                {
                  key: 'totalPrice',
                  label: t('reports:detailedAccrual.columns.totalPrice'),
                  align: 'right' as const,
                },
              ].map((col, idx) => (
                <TableCell
                  key={col.key}
                  align={col.align}
                  sx={(theme) => ({
                    whiteSpace: 'nowrap',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    bgcolor:
                      idx >= 10
                        ? alpha(
                            theme.palette.info.main,
                            theme.palette.mode === 'dark' ? 0.16 : 0.08,
                          )
                        : alpha(
                            theme.palette.primary.main,
                            theme.palette.mode === 'dark' ? 0.12 : 0.05,
                          ),
                    ...(idx === 10 ? { borderLeft: 1, borderColor: 'divider' } : {}),
                  })}
                >
                  {col.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {group.rows.map((row: DetailedAccrualRow, idx: number) => (
              <TableRow key={row.leaseId} hover>
                <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {idx + 1}
                </TableCell>
                <TableCell sx={{ minWidth: 185 }}>
                  <Stack spacing={0.25}>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setInspectLeaseId(row.leaseId)}
                      sx={{
                        p: 0,
                        minWidth: 0,
                        justifyContent: 'flex-start',
                        textAlign: 'left',
                        fontWeight: 600,
                        textTransform: 'none',
                      }}
                    >
                      {row.tenantBrandName && row.tenantBrandName !== row.tenantName
                        ? `${row.tenantName} (${row.tenantBrandName})`
                        : row.tenantName}
                    </Button>
                    <Stack
                      direction="row"
                      spacing={0.5}
                      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {row.leaseNumber}
                      </Typography>
                      {row.isUnderLitigation ? (
                        <Chip
                          size="small"
                          color="error"
                          variant="outlined"
                          label={t('reports:detailedAccrual.underLitigationChip')}
                          sx={{ height: 18, fontSize: '0.65rem' }}
                        />
                      ) : null}
                    </Stack>
                  </Stack>
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                  {row.roomNumber}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                  {row.sqmPriceCents !== null ? formatMoney(row.sqmPriceCents) : '—'}
                </TableCell>
                <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {row.areaSqm !== null ? row.areaSqm.toFixed(2) : '—'}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                  {formatMoney(row.pricePerMonthCents)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                  {formatMoney(row.serviceChargeMonthlyCents)}
                </TableCell>
                <TableCell>
                  <RangeCell
                    startIso={row.contractStartDate}
                    endIso={row.contractEndDate}
                    mode={calendarMode}
                  />
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={
                      row.daysOverdue > 90 ? 'error' : row.daysOverdue > 30 ? 'warning' : 'default'
                    }
                    label={t('reports:detailedAccrual.daysSuffix', { count: row.daysOverdue })}
                  />
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                >
                  {formatMoney(row.accrualCents)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={(theme) => ({
                    borderLeft: 1,
                    borderColor: 'divider',
                    bgcolor: alpha(
                      theme.palette.info.main,
                      theme.palette.mode === 'dark' ? 0.08 : 0.03,
                    ),
                    fontVariantNumeric: 'tabular-nums',
                  })}
                >
                  {row.nextInvoiceMonths}
                </TableCell>
                <TableCell
                  sx={(theme) => ({
                    bgcolor: alpha(
                      theme.palette.info.main,
                      theme.palette.mode === 'dark' ? 0.08 : 0.03,
                    ),
                  })}
                >
                  <RangeCell
                    startIso={row.paymentDurationStart}
                    endIso={row.paymentDurationEnd}
                    mode={calendarMode}
                  />
                </TableCell>
                <TableCell
                  align="right"
                  sx={(theme) => ({
                    bgcolor: alpha(
                      theme.palette.info.main,
                      theme.palette.mode === 'dark' ? 0.08 : 0.03,
                    ),
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  })}
                >
                  {formatMoney(row.nextInvoicesTotalCents)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell
                colSpan={4}
                sx={(theme) => ({
                  fontWeight: 700,
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.2 : 0.08,
                  ),
                })}
              >
                {t('reports:detailedAccrual.totalLabel')}
              </TableCell>
              <TableCell
                align="right"
                sx={(theme) => ({
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.2 : 0.08,
                  ),
                })}
              >
                {group.totalAreaSqm.toFixed(2)}
              </TableCell>
              <TableCell
                align="right"
                sx={(theme) => ({
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.2 : 0.08,
                  ),
                })}
              >
                {formatMoney(group.totalPricePerMonthCents)}
              </TableCell>
              <TableCell
                align="right"
                sx={(theme) => ({
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.2 : 0.08,
                  ),
                })}
              >
                {formatMoney(group.totalServiceChargeCents)}
              </TableCell>
              <TableCell
                colSpan={2}
                sx={(theme) => ({
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.2 : 0.08,
                  ),
                })}
              />
              <TableCell
                align="right"
                sx={(theme) => ({
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                  bgcolor: alpha(
                    theme.palette.primary.main,
                    theme.palette.mode === 'dark' ? 0.2 : 0.08,
                  ),
                })}
              >
                {formatMoney(group.totalAccrualCents)}
              </TableCell>
              <TableCell
                sx={(theme) => ({
                  borderLeft: 1,
                  borderColor: 'divider',
                  bgcolor: alpha(
                    theme.palette.info.main,
                    theme.palette.mode === 'dark' ? 0.22 : 0.12,
                  ),
                })}
              />
              <TableCell
                align="right"
                sx={(theme) => ({
                  fontWeight: 700,
                  bgcolor: alpha(
                    theme.palette.info.main,
                    theme.palette.mode === 'dark' ? 0.22 : 0.12,
                  ),
                })}
              >
                {t('reports:detailedAccrual.totalLabel')}
              </TableCell>
              <TableCell
                align="right"
                sx={(theme) => ({
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                  bgcolor: alpha(
                    theme.palette.info.main,
                    theme.palette.mode === 'dark' ? 0.22 : 0.12,
                  ),
                })}
              >
                {formatMoney(group.totalNextInvoicesCents)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>
    </Paper>
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('reports:detailedAccrual.title')}
        subtitle={t('reports:detailedAccrual.subtitle', { date: subtitleDate })}
        actions={
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="outlined"
              disabled={busy !== null}
              startIcon={<TableChartOutlinedIcon fontSize="small" />}
              label={t('reports:management.exports.exportExcel')}
              menuTitle={t('common:actions.chooseExportLanguage')}
              onSelectLanguage={(lang) => void handleExportExcel(lang)}
            />
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="outlined"
              disabled={busy !== null}
              startIcon={<DescriptionOutlinedIcon fontSize="small" />}
              label={t('reports:management.exports.exportWord')}
              menuTitle={t('common:actions.chooseExportLanguage')}
              onSelectLanguage={(lang) => void handleExportWord(lang)}
            />
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="contained"
              disabled={busy !== null}
              startIcon={<PictureAsPdfOutlinedIcon fontSize="small" />}
              label={t('reports:management.exports.printPdf')}
              menuTitle={t('common:actions.chooseExportLanguage')}
              onSelectLanguage={(lang) => void handleExportPdf(lang)}
            />
          </Stack>
        }
      />

      <ExportResultBanner file={lastFile} onDismiss={() => setLastFile(null)} />

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={t('reports:detailedAccrual.kpis.totalAccrued')}
            value={formatMoney(visibleTotals.totalAccrualCents)}
            tone="warning"
            chipLabel={`${t('reports:detailedAccrual.kpis.accruedTag30Day')} · ${
              capAccrualAtUnpaidTotal
                ? t('reports:detailedAccrual.kpis.accruedTagCapped')
                : t('reports:detailedAccrual.kpis.accruedTagUncapped')
            }`}
            chipColor="warning"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={t('reports:detailedAccrual.kpis.nextInvoicesTotal')}
            value={formatMoney(visibleTotals.totalNextInvoicesCents)}
            tone="default"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={t('reports:detailedAccrual.kpis.unearnedBilled')}
            value={formatMoney(visibleTotals.totalUnearnedCents)}
            caption={t('reports:detailedAccrual.kpis.unearnedHelper')}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={t('reports:detailedAccrual.kpis.overdueAccounts')}
            value={String(visibleTotals.rowCount)}
            caption={t('reports:detailedAccrual.kpis.monthlyRollup', {
              rent: formatMoney(visibleTotals.totalPricePerMonthCents),
              service: formatMoney(visibleTotals.totalServiceChargeCents),
            })}
            tone={visibleTotals.rowCount > 0 ? 'warning' : 'success'}
          />
        </Grid>
      </Grid>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Grid container spacing={2} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                select
                fullWidth
                size="small"
                label={t('reports:detailedAccrual.filters.building')}
                value={buildingId}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setFloorFilter('');
                }}
              >
                <MenuItem value="">{t('reports:detailedAccrual.filters.allBuildings')}</MenuItem>
                {(data?.availableBuildings ?? []).map((b) => (
                  <MenuItem key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label={t('reports:detailedAccrual.filters.asOfDate')}
                value={asOfDate}
                onChange={(e) => {
                  if (e.target.value) setAsOfDate(e.target.value);
                }}
                helperText={asOfDual.ec ? `${asOfDual.ec} (${asOfCompactEc})` : undefined}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </Grid>

            <Grid size={{ xs: 6, sm: 4, md: 2 }}>
              <TextField
                select
                fullWidth
                size="small"
                label={t('reports:detailedAccrual.filters.floor')}
                value={floorFilter}
                onChange={(e) => setFloorFilter(e.target.value)}
              >
                <MenuItem value="">{t('reports:detailedAccrual.filters.allFloors')}</MenuItem>
                {(data?.availableFloors ?? []).map((fl) => (
                  <MenuItem key={fl} value={String(fl)}>
                    {formatFloorShortCode(fl)}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid size={{ xs: 6, sm: 4, md: 2.25 }}>
              <TextField
                select
                fullWidth
                size="small"
                label={t('reports:detailedAccrual.filters.litigation')}
                value={litigationScope}
                onChange={(e) => setLitigationScope(e.target.value as AccrualLitigationScope)}
              >
                <MenuItem value="all">
                  {t('reports:detailedAccrual.filters.litigationAll')}
                </MenuItem>
                <MenuItem value="exclude">
                  {t('reports:detailedAccrual.filters.litigationExclude')}
                </MenuItem>
                <MenuItem value="only">
                  {t('reports:detailedAccrual.filters.litigationOnly')}
                </MenuItem>
              </TextField>
            </Grid>

            <Grid size={{ xs: 12, sm: 4, md: 2.25 }}>
              <TextField
                select
                fullWidth
                size="small"
                label={t('reports:detailedAccrual.filters.minDaysOverdue')}
                value={String(minDaysOverdue)}
                onChange={(e) => setMinDaysOverdue(Number(e.target.value) || 0)}
              >
                <MenuItem value="0">{t('reports:detailedAccrual.filters.daysPresetAll')}</MenuItem>
                <MenuItem value="7">{t('reports:detailedAccrual.filters.daysPreset7')}</MenuItem>
                <MenuItem value="30">{t('reports:detailedAccrual.filters.daysPreset30')}</MenuItem>
                <MenuItem value="60">{t('reports:detailedAccrual.filters.daysPreset60')}</MenuItem>
                <MenuItem value="90">{t('reports:detailedAccrual.filters.daysPreset90')}</MenuItem>
              </TextField>
            </Grid>
          </Grid>

          <Stack
            direction="row"
            spacing={2}
            sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            useFlexGap
          >
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
              useFlexGap
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  {t('reports:detailedAccrual.filters.calendarMode')}
                </Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={calendarMode}
                  aria-label={t('reports:detailedAccrual.filters.calendarMode')}
                  onChange={(_e, next: AccrualCalendarMode | null) => {
                    if (next) setCalendarMode(next);
                  }}
                >
                  <ToggleButton value="ec">
                    {t('reports:detailedAccrual.filters.calendarEc')}
                  </ToggleButton>
                  <ToggleButton value="gc">
                    {t('reports:detailedAccrual.filters.calendarGc')}
                  </ToggleButton>
                  <ToggleButton value="dual">
                    {t('reports:detailedAccrual.filters.calendarDual')}
                  </ToggleButton>
                </ToggleButtonGroup>
              </Stack>

              <TextField
                select
                size="small"
                label={t('reports:detailedAccrual.filters.sortBy')}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as AccrualSortKey)}
                sx={{ minWidth: 210 }}
              >
                <MenuItem value="daysOverdueDesc">
                  {t('reports:detailedAccrual.filters.sortDaysDesc')}
                </MenuItem>
                <MenuItem value="accrualDesc">
                  {t('reports:detailedAccrual.filters.sortAccrualDesc')}
                </MenuItem>
                <MenuItem value="nextTotalDesc">
                  {t('reports:detailedAccrual.filters.sortNextTotalDesc')}
                </MenuItem>
                <MenuItem value="roomAsc">
                  {t('reports:detailedAccrual.filters.sortRoomAsc')}
                </MenuItem>
                <MenuItem value="tenantAsc">
                  {t('reports:detailedAccrual.filters.sortTenantAsc')}
                </MenuItem>
              </TextField>

              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={includeServiceChargeInAccrual}
                    onChange={(_e, checked) => setIncludeServiceChargeInAccrual(checked)}
                  />
                }
                label={
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2">
                      {t('reports:detailedAccrual.filters.includeServiceCharge')}
                    </Typography>
                    <Tooltip
                      title={t('reports:detailedAccrual.filters.includeServiceChargeTooltip')}
                    >
                      <InfoOutlinedIcon fontSize="inherit" color="action" />
                    </Tooltip>
                  </Stack>
                }
              />

              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={capAccrualAtUnpaidTotal}
                    onChange={(_e, checked) => setCapAccrualAtUnpaidTotal(checked)}
                  />
                }
                label={
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2">
                      {t('reports:detailedAccrual.filters.capAtUnpaidTotal')}
                    </Typography>
                    <Tooltip title={t('reports:detailedAccrual.filters.capAtUnpaidTotalTooltip')}>
                      <InfoOutlinedIcon fontSize="inherit" color="action" />
                    </Tooltip>
                  </Stack>
                }
              />
            </Stack>

            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('reports:detailedAccrual.filters.searchPlaceholder')}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <Button
                size="small"
                variant="outlined"
                startIcon={<RestartAltIcon fontSize="small" />}
                onClick={resetFilters}
              >
                {t('reports:detailedAccrual.filters.reset')}
              </Button>
            </Stack>
          </Stack>
        </Stack>
      </Paper>

      {query.isLoading && !data ? (
        <Stack spacing={2}>
          <Skeleton variant="rounded" height={240} />
          <Skeleton variant="rounded" height={240} />
        </Stack>
      ) : filteredBuildings.length === 0 ? (
        <EmptyState
          title={t('reports:detailedAccrual.noRowsTitle')}
          description={t('reports:detailedAccrual.noRowsDesc')}
        />
      ) : (
        <Stack spacing={2.5}>
          {filteredBuildings.map(renderGroupTable)}

          {filteredBuildings.length > 1 ? (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack
                direction="row"
                spacing={2}
                sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
                useFlexGap
              >
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {t('reports:detailedAccrual.grandTotalsTitle', {
                    count: filteredBuildings.length,
                  })}
                </Typography>
                <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap' }} useFlexGap>
                  <Typography variant="body2">
                    {t('reports:detailedAccrual.columns.area')}:{' '}
                    <strong>{visibleTotals.totalAreaSqm.toFixed(2)}</strong>
                  </Typography>
                  <Typography variant="body2">
                    {t('reports:detailedAccrual.columns.pricePerMonth')}:{' '}
                    <strong>{formatMoney(visibleTotals.totalPricePerMonthCents)}</strong>
                  </Typography>
                  <Typography variant="body2">
                    {t('reports:detailedAccrual.columns.serviceCharge')}:{' '}
                    <strong>{formatMoney(visibleTotals.totalServiceChargeCents)}</strong>
                  </Typography>
                  <Typography variant="body2" color="warning.main">
                    {t('reports:detailedAccrual.columns.accrual')}:{' '}
                    <strong>{formatMoney(visibleTotals.totalAccrualCents)}</strong>
                  </Typography>
                  <Typography variant="body2" color="info.main">
                    {t('reports:detailedAccrual.columns.totalPrice')}:{' '}
                    <strong>{formatMoney(visibleTotals.totalNextInvoicesCents)}</strong>
                  </Typography>
                </Stack>
              </Stack>
            </Paper>
          ) : null}
        </Stack>
      )}

      <ChargeDetailsHost
        chargeId={inspectChargeId}
        canEdit={canManage}
        confirmedPayment={confirmedPayment}
        onClose={() => {
          setInspectChargeId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
        }}
        onChanged={refreshAll}
        onViewLease={(leaseId) => {
          setReturnChargeId(inspectChargeId);
          setInspectChargeId(null);
          setInspectLeaseId(leaseId);
        }}
        onPayCharge={(ch) => openPaymentForCharge(ch)}
      />

      <LeaseDetailsHost
        leaseId={inspectLeaseId}
        canManage={canManage}
        onClose={() => {
          setInspectLeaseId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
        }}
        onBack={
          returnChargeId
            ? () => {
                setInspectLeaseId(null);
                setInspectChargeId(returnChargeId);
                setReturnChargeId(null);
              }
            : undefined
        }
        backLabel={returnChargeId ? t('tenants:drawer.backToInvoice') : undefined}
        onChanged={refreshAll}
        onInspectCharge={(ch) => {
          setInspectLeaseId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
          setInspectChargeId(ch.id);
        }}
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
            setInspectLeaseId(null);
            setReturnChargeId(null);
            setInspectChargeId(createdPayment.chargeId);
          }
          await refreshAll();
        }}
      />
    </Stack>
  );
}
