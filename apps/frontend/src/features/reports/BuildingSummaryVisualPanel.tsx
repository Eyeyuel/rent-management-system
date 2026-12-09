import {
  Box,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { PieChart } from '@mui/x-charts/PieChart';
import type { CollectionSummaryRow, ReportMonthlyTrendPoint } from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveBrightChartColor } from '../../utils/chart-colors.ts';
import {
  formatReportMonthLabel,
  ReportChartEmptyState,
  ReportPieCenterLabel,
  resolveReportChartLocale,
} from './report-chart-helpers.tsx';

interface BuildingSummaryVisualPanelProps {
  rows: CollectionSummaryRow[];
  monthlyTrend: ReportMonthlyTrendPoint[];
  fromMonth: string;
  toMonth: string;
  formatMoney: (cents: number) => string;
}

function AreaGradient({ color, id }: { color: string; id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity={0.35} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

export function BuildingSummaryVisualPanel({
  rows,
  monthlyTrend,
  fromMonth,
  toMonth,
  formatMoney,
}: BuildingSummaryVisualPanelProps) {
  const { t, i18n } = useTranslation('reports');
  const theme = useTheme();
  const [userChartMode, setUserChartMode] = useState<'bar' | 'line' | null>(null);
  const billedGradId = useId();
  const collectedGradId = useId();
  const expensesGradId = useId();

  const chartLocale = resolveReportChartLocale(i18n.language);
  const compactFormatter = useMemo(
    () => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
    [],
  );

  const totals = useMemo(() => {
    const agg = rows.reduce(
      (acc, r) => ({
        roomCount: acc.roomCount + r.roomCount,
        baseRentCents: acc.baseRentCents + r.baseRentCents,
        vatCents: acc.vatCents + r.vatCents,
        withholdingCents: acc.withholdingCents + r.withholdingCents,
        utilitiesTotalCents: acc.utilitiesTotalCents + r.utilitiesTotalCents,
        billedCents: acc.billedCents + r.billedCents,
        collectedCents: acc.collectedCents + r.collectedCents,
        outstandingCents: acc.outstandingCents + r.outstandingCents,
        expensesCents: acc.expensesCents + r.expensesCents,
        netOperatingCents: acc.netOperatingCents + r.netOperatingCents,
      }),
      {
        roomCount: 0,
        baseRentCents: 0,
        vatCents: 0,
        withholdingCents: 0,
        utilitiesTotalCents: 0,
        billedCents: 0,
        collectedCents: 0,
        outstandingCents: 0,
        expensesCents: 0,
        netOperatingCents: 0,
      },
    );
    const rate =
      agg.billedCents > 0 ? Math.round((agg.collectedCents / agg.billedCents) * 1000) / 10 : null;
    return { ...agg, collectionRatePercent: rate };
  }, [rows]);

  const primaryColor = resolveBrightChartColor(theme, 'primary');
  const successColor = resolveBrightChartColor(theme, 'success');
  const warningColor = resolveBrightChartColor(theme, 'warning');
  const infoColor = resolveBrightChartColor(theme, 'info');

  const isMultiMonth = monthlyTrend.length > 1;
  const effectiveMode: 'bar' | 'line' = userChartMode ?? (monthlyTrend.length > 8 ? 'line' : 'bar');

  const formatTooltipMoney = (val: number | null) =>
    val === null ? '' : formatMoney(Math.round(val * 100));
  const formatCompactAxis = (val: number) => compactFormatter.format(val);

  const includeYearInLabels = monthlyTrend.length > 6;
  const monthLabels = monthlyTrend.map((pt) =>
    formatReportMonthLabel(pt.periodMonth, chartLocale, includeYearInLabels),
  );
  const billedSeries = monthlyTrend.map((pt) => fromCents(pt.billedCents));
  const collectedSeries = monthlyTrend.map((pt) => fromCents(pt.collectedCents));
  const expensesSeries = monthlyTrend.map((pt) => fromCents(pt.expensesCents));

  const hasFinancialActivity =
    totals.billedCents > 0 || totals.collectedCents > 0 || totals.expensesCents > 0;

  const singleMonthCategories = [
    t('columns.baseRent'),
    t('columns.vat'),
    t('columns.utilities'),
    t('columns.billed'),
    t('columns.collected'),
    t('columns.expenses'),
    t('columns.netOperating'),
  ];
  const singleMonthValues = [
    fromCents(totals.baseRentCents),
    fromCents(totals.vatCents),
    fromCents(totals.utilitiesTotalCents),
    fromCents(totals.billedCents),
    fromCents(totals.collectedCents),
    fromCents(totals.expensesCents),
    fromCents(totals.netOperatingCents),
  ];

  const pieSlices = [
    {
      label: t('columns.collected'),
      value: totals.collectedCents,
      color: successColor,
    },
    {
      label: t('columns.outstanding'),
      value: totals.outstandingCents,
      color: warningColor,
    },
  ].filter((s) => s.value > 0);

  const periodRangeLabel = fromMonth === toMonth ? fromMonth : `${fromMonth} – ${toMonth}`;

  const statementLines: Array<{
    key: string;
    label: string;
    value: string;
    emphasis?: 'subtotal' | 'net';
    tone?: 'default' | 'success' | 'warning' | 'primary';
  }> = [
    {
      key: 'rooms',
      label: t('columns.rooms'),
      value: String(totals.roomCount),
    },
    {
      key: 'base',
      label: t('columns.baseRent'),
      value: formatMoney(totals.baseRentCents),
    },
    {
      key: 'vat',
      label: `+ ${t('columns.vat')}`,
      value: formatMoney(totals.vatCents),
    },
    {
      key: 'wht',
      label: `− ${t('columns.withholding')}`,
      value: formatMoney(totals.withholdingCents),
    },
    {
      key: 'util',
      label: `+ ${t('columns.utilities')}`,
      value: formatMoney(totals.utilitiesTotalCents),
    },
    {
      key: 'billed',
      label: t('summary.totalBilled'),
      value: formatMoney(totals.billedCents),
      emphasis: 'subtotal',
      tone: 'primary',
    },
    {
      key: 'collected',
      label: t('columns.collected'),
      value: formatMoney(totals.collectedCents),
      tone: 'success',
    },
    {
      key: 'outstanding',
      label: t('columns.outstanding'),
      value: formatMoney(totals.outstandingCents),
      tone: totals.outstandingCents > 0 ? 'warning' : 'default',
    },
    {
      key: 'expenses',
      label: t('summary.operatingExpenses'),
      value: formatMoney(totals.expensesCents),
      tone: totals.expensesCents > 0 ? 'warning' : 'default',
    },
    {
      key: 'net',
      label: t('summary.netOperating'),
      value: formatMoney(totals.netOperatingCents),
      emphasis: 'net',
      tone: totals.netOperatingCents >= 0 ? 'success' : 'warning',
    },
  ];

  const toneColorMap = {
    default: 'text.primary',
    primary: 'primary.main',
    success: 'success.main',
    warning: 'warning.main',
  } as const;

  if (rows.length === 0) {
    return (
      <Card variant="outlined">
        <CardContent>
          <ReportChartEmptyState message={t('visuals.noBuildingData')} height={260} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Grid container spacing={2}>
      {/* Left: Cashflow / Period Financial Chart */}
      <Grid size={{ xs: 12, lg: 7 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{
                justifyContent: 'space-between',
                alignItems: { xs: 'flex-start', sm: 'center' },
              }}
            >
              <Box>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {isMultiMonth
                    ? t('visuals.buildingSummary.multiMonthTitle')
                    : t('visuals.buildingSummary.singleMonthTitle')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {isMultiMonth
                    ? t('visuals.buildingSummary.multiMonthDesc', { range: periodRangeLabel })
                    : t('visuals.buildingSummary.singleMonthDesc', { range: periodRangeLabel })}
                </Typography>
              </Box>
              {isMultiMonth ? (
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={effectiveMode}
                  onChange={(_e, next: 'bar' | 'line' | null) => {
                    if (next) setUserChartMode(next);
                  }}
                >
                  <ToggleButton value="bar">{t('visuals.buildingSummary.barMode')}</ToggleButton>
                  <ToggleButton value="line">{t('visuals.buildingSummary.trendMode')}</ToggleButton>
                </ToggleButtonGroup>
              ) : null}
            </Stack>

            {isMultiMonth ? (
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {[
                  { label: t('columns.billed'), color: primaryColor },
                  { label: t('columns.collected'), color: successColor },
                  { label: t('columns.expenses'), color: warningColor },
                ].map((item) => (
                  <Stack
                    key={item.label}
                    direction="row"
                    spacing={0.5}
                    sx={{ alignItems: 'center' }}
                  >
                    <Box
                      aria-hidden="true"
                      sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color }}
                    />
                    <Typography variant="caption" color="text.secondary">
                      {item.label}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            ) : null}

            <Box sx={{ flexGrow: 1, minHeight: 280 }}>
              {!hasFinancialActivity ? (
                <ReportChartEmptyState message={t('visuals.noPeriodActivity')} height={280} />
              ) : isMultiMonth && effectiveMode === 'line' ? (
                <LineChart
                  colors={[primaryColor, successColor, warningColor]}
                  xAxis={[{ scaleType: 'point', data: monthLabels, height: 28 }]}
                  yAxis={[{ width: 58, valueFormatter: formatCompactAxis }]}
                  series={[
                    {
                      id: 'summary-billed',
                      label: t('columns.billed'),
                      data: billedSeries,
                      curve: 'linear',
                      area: true,
                      showMark: monthlyTrend.length <= 12,
                      valueFormatter: formatTooltipMoney,
                    },
                    {
                      id: 'summary-collected',
                      label: t('columns.collected'),
                      data: collectedSeries,
                      curve: 'linear',
                      area: true,
                      showMark: monthlyTrend.length <= 12,
                      valueFormatter: formatTooltipMoney,
                    },
                    {
                      id: 'summary-expenses',
                      label: t('columns.expenses'),
                      data: expensesSeries,
                      curve: 'linear',
                      area: true,
                      showMark: monthlyTrend.length <= 12,
                      valueFormatter: formatTooltipMoney,
                    },
                  ]}
                  height={290}
                  margin={{ left: 4, right: 20, top: 16, bottom: 4 }}
                  grid={{ horizontal: true }}
                  sx={{
                    '& .MuiAreaElement-series-summary-billed': {
                      fill: `url('#${billedGradId}')`,
                    },
                    '& .MuiAreaElement-series-summary-collected': {
                      fill: `url('#${collectedGradId}')`,
                    },
                    '& .MuiAreaElement-series-summary-expenses': {
                      fill: `url('#${expensesGradId}')`,
                    },
                  }}
                  hideLegend
                >
                  <AreaGradient color={primaryColor} id={billedGradId} />
                  <AreaGradient color={successColor} id={collectedGradId} />
                  <AreaGradient color={warningColor} id={expensesGradId} />
                </LineChart>
              ) : isMultiMonth ? (
                <BarChart
                  borderRadius={6}
                  colors={[primaryColor, successColor, warningColor]}
                  xAxis={[{ scaleType: 'band', data: monthLabels, height: 28 }]}
                  yAxis={[{ width: 58, valueFormatter: formatCompactAxis }]}
                  series={[
                    {
                      id: 'bar-billed',
                      label: t('columns.billed'),
                      data: billedSeries,
                      valueFormatter: formatTooltipMoney,
                    },
                    {
                      id: 'bar-collected',
                      label: t('columns.collected'),
                      data: collectedSeries,
                      valueFormatter: formatTooltipMoney,
                    },
                    {
                      id: 'bar-expenses',
                      label: t('columns.expenses'),
                      data: expensesSeries,
                      valueFormatter: formatTooltipMoney,
                    },
                  ]}
                  height={290}
                  margin={{ left: 4, right: 16, top: 16, bottom: 4 }}
                  grid={{ horizontal: true }}
                  hideLegend
                />
              ) : (
                <BarChart
                  borderRadius={6}
                  colors={[infoColor]}
                  xAxis={[{ scaleType: 'band', data: singleMonthCategories, height: 32 }]}
                  yAxis={[{ width: 58, valueFormatter: formatCompactAxis }]}
                  series={[
                    {
                      id: 'single-month-breakdown',
                      label: periodRangeLabel,
                      data: singleMonthValues,
                      valueFormatter: formatTooltipMoney,
                    },
                  ]}
                  height={290}
                  margin={{ left: 4, right: 16, top: 16, bottom: 4 }}
                  grid={{ horizontal: true }}
                  hideLegend
                />
              )}
            </Box>
          </CardContent>
        </Card>
      </Grid>

      {/* Right: Collection Donut + Vertical Reconciled Financial Statement */}
      <Grid size={{ xs: 12, lg: 5 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t('visuals.buildingSummary.statementTitle')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('visuals.buildingSummary.statementDesc')}
                </Typography>
              </Box>
              {totals.collectionRatePercent !== null ? (
                <Chip
                  size="small"
                  color={totals.collectionRatePercent >= 85 ? 'success' : 'warning'}
                  label={`${totals.collectionRatePercent}%`}
                />
              ) : null}
            </Stack>

            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              {pieSlices.length > 0 ? (
                <PieChart
                  colors={pieSlices.map((s) => s.color)}
                  margin={{ left: 40, right: 40, top: 20, bottom: 20 }}
                  series={[
                    {
                      data: pieSlices.map((s) => ({ label: s.label, value: s.value })),
                      innerRadius: 56,
                      outerRadius: 76,
                      paddingAngle: pieSlices.length > 1 ? 2 : 0,
                      cornerRadius: 4,
                      valueFormatter: (item) => formatMoney(item.value),
                    },
                  ]}
                  height={180}
                  width={220}
                  hideLegend
                >
                  <ReportPieCenterLabel
                    primaryText={
                      totals.collectionRatePercent !== null
                        ? `${totals.collectionRatePercent}%`
                        : '—'
                    }
                    secondaryText={t('visuals.buildingSummary.collectedCenter')}
                  />
                </PieChart>
              ) : (
                <Box
                  sx={{
                    width: 148,
                    height: 148,
                    my: 1.5,
                    borderRadius: '50%',
                    border: '18px solid',
                    borderColor: 'action.hover',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Typography variant="h6" color="text.secondary">
                    —
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('visuals.buildingSummary.collectedCenter')}
                  </Typography>
                </Box>
              )}
            </Box>

            <Stack spacing={0.75}>
              {statementLines.map((line) => (
                <Box key={line.key}>
                  {line.emphasis === 'subtotal' || line.emphasis === 'net' ? (
                    <Divider sx={{ my: 0.5 }} />
                  ) : null}
                  <Stack
                    direction="row"
                    sx={{ justifyContent: 'space-between', alignItems: 'center', py: 0.25 }}
                  >
                    <Typography
                      variant="body2"
                      color={line.emphasis ? 'text.primary' : 'text.secondary'}
                      sx={{ fontWeight: line.emphasis ? 600 : 400 }}
                    >
                      {line.label}
                    </Typography>
                    <Typography
                      variant="body2"
                      className="tabular-nums"
                      sx={{
                        fontWeight: line.emphasis ? 700 : 500,
                        color: toneColorMap[line.tone ?? 'default'],
                      }}
                    >
                      {line.value}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
