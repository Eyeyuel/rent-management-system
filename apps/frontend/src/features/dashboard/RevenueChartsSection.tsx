import { Box, Card, CardContent, Chip, Grid, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import type { BuildingMonthlyTrendPoint } from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { resolveBrightChartColor } from './chart-colors.ts';

function AreaGradient({ color, id }: { color: string; id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity={0.45} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

function formatShortMonth(periodMonth: string, locale: string): string {
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  if (Number.isNaN(year) || Number.isNaN(monthIdx)) {
    return periodMonth;
  }
  return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, monthIdx, 1)),
  );
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <Box
      sx={{
        height: 250,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        px: 3,
        mt: 1,
        borderRadius: 1,
        border: '1px dashed',
        borderColor: 'divider',
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {message}
      </Typography>
    </Box>
  );
}

export function RevenueChartsSection({
  monthlyTrend,
}: {
  monthlyTrend: BuildingMonthlyTrendPoint[];
}) {
  const { t, i18n } = useTranslation('dashboard');
  const theme = useTheme();
  const formatMoney = useFormatMoney();
  const billedGradId = useId();
  const collectedGradId = useId();
  const expensesGradId = useId();

  const intlLocale = i18n.language === 'am' ? 'am-ET' : i18n.language === 'ti' ? 'ti-ER' : 'en-US';
  const compactFormatter = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  });

  const months = monthlyTrend.map((point) => formatShortMonth(point.month, intlLocale));
  const billedData = monthlyTrend.map((point) => fromCents(point.billedCents));
  const collectedData = monthlyTrend.map((point) => fromCents(point.collectedCents));
  const expensesData = monthlyTrend.map((point) => fromCents(point.expensesCents));

  const totalBilledCents = monthlyTrend.reduce((sum, p) => sum + p.billedCents, 0);
  const totalCollectedCents = monthlyTrend.reduce((sum, p) => sum + p.collectedCents, 0);
  const totalExpensesCents = monthlyTrend.reduce((sum, p) => sum + p.expensesCents, 0);
  const netOperating6mCents = totalCollectedCents - totalExpensesCents;

  const hasActivity = totalBilledCents > 0 || totalCollectedCents > 0 || totalExpensesCents > 0;

  const collectionRatePercent =
    totalBilledCents > 0 ? Math.round((totalCollectedCents / totalBilledCents) * 100) : null;
  const operatingMarginPercent =
    totalCollectedCents > 0 ? Math.round((netOperating6mCents / totalCollectedCents) * 100) : null;

  const formatTooltipMoney = (value: number | null) =>
    value === null ? '' : formatMoney(Math.round(value * 100));

  const formatCompactYAxis = (value: number) => compactFormatter.format(value);

  const trendColorPalette: [string, string, string] = [
    resolveBrightChartColor(theme, 'primary'),
    resolveBrightChartColor(theme, 'success'),
    resolveBrightChartColor(theme, 'warning'),
  ];

  const barColorPalette: [string, string, string] = [
    theme.palette.primary.dark,
    theme.palette.primary.main,
    theme.palette.primary.light,
  ];

  const seriesLegend = [
    { label: t('overview.charts.billedSeries'), color: trendColorPalette[0] },
    { label: t('overview.charts.collectedSeries'), color: trendColorPalette[1] },
    { label: t('overview.charts.expensesSeries'), color: trendColorPalette[2] },
  ];

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Card variant="outlined" sx={{ width: '100%', height: '100%' }}>
          <CardContent>
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}
            >
              <Typography component="h2" variant="subtitle2">
                {t('overview.charts.cashflowTrendTitle')}
              </Typography>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                {seriesLegend.map((item) => (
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
            </Stack>
            <Stack sx={{ justifyContent: 'space-between' }}>
              <Stack
                direction="row"
                sx={{
                  alignContent: { xs: 'center', sm: 'flex-start' },
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Typography variant="h4" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(totalCollectedCents)}
                </Typography>
                {collectionRatePercent !== null ? (
                  <Chip
                    size="small"
                    color={
                      collectionRatePercent >= 85
                        ? 'success'
                        : collectionRatePercent >= 50
                          ? 'warning'
                          : 'error'
                    }
                    label={t('overview.charts.collectionRateChip', { rate: collectionRatePercent })}
                  />
                ) : null}
              </Stack>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('overview.charts.cashflowTrendSubtitle')}
              </Typography>
            </Stack>
            {hasActivity ? (
              <LineChart
                colors={trendColorPalette}
                xAxis={[{ scaleType: 'point', data: months, height: 24 }]}
                yAxis={[{ width: 54, valueFormatter: formatCompactYAxis }]}
                series={[
                  {
                    id: 'billed',
                    label: t('overview.charts.billedSeries'),
                    data: billedData,
                    curve: 'linear',
                    area: true,
                    showMark: false,
                    valueFormatter: formatTooltipMoney,
                  },
                  {
                    id: 'collected',
                    label: t('overview.charts.collectedSeries'),
                    data: collectedData,
                    curve: 'linear',
                    area: true,
                    showMark: false,
                    valueFormatter: formatTooltipMoney,
                  },
                  {
                    id: 'expenses',
                    label: t('overview.charts.expensesSeries'),
                    data: expensesData,
                    curve: 'linear',
                    area: true,
                    showMark: false,
                    valueFormatter: formatTooltipMoney,
                  },
                ]}
                height={250}
                margin={{ left: 0, right: 20, top: 20, bottom: 0 }}
                grid={{ horizontal: true }}
                sx={{
                  '& .MuiAreaElement-series-billed': {
                    fill: `url('#${billedGradId}')`,
                  },
                  '& .MuiAreaElement-series-collected': {
                    fill: `url('#${collectedGradId}')`,
                  },
                  '& .MuiAreaElement-series-expenses': {
                    fill: `url('#${expensesGradId}')`,
                  },
                }}
                hideLegend
              >
                <AreaGradient color={trendColorPalette[0]} id={billedGradId} />
                <AreaGradient color={trendColorPalette[1]} id={collectedGradId} />
                <AreaGradient color={trendColorPalette[2]} id={expensesGradId} />
              </LineChart>
            ) : (
              <ChartEmptyState message={t('overview.charts.noDataYet')} />
            )}
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Card variant="outlined" sx={{ width: '100%', height: '100%' }}>
          <CardContent>
            <Typography component="h2" variant="subtitle2" gutterBottom>
              {t('overview.charts.monthlyMixTitle')}
            </Typography>
            <Stack sx={{ justifyContent: 'space-between' }}>
              <Stack
                direction="row"
                sx={{
                  alignContent: { xs: 'center', sm: 'flex-start' },
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <Typography variant="h4" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(netOperating6mCents)}
                </Typography>
                {operatingMarginPercent !== null ? (
                  <Chip
                    size="small"
                    color={netOperating6mCents >= 0 ? 'success' : 'error'}
                    label={`${operatingMarginPercent >= 0 ? '+' : ''}${operatingMarginPercent}%`}
                  />
                ) : totalExpensesCents > 0 ? (
                  <Chip size="small" color="error" label={t('overview.charts.netDeficitLabel')} />
                ) : null}
              </Stack>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('overview.charts.monthlyMixSubtitle')}
              </Typography>
            </Stack>
            {hasActivity ? (
              <BarChart
                borderRadius={8}
                colors={barColorPalette}
                xAxis={[{ scaleType: 'band', categoryGapRatio: 0.5, data: months, height: 24 }]}
                yAxis={[{ width: 54, valueFormatter: formatCompactYAxis }]}
                series={[
                  {
                    id: 'billed-bar',
                    label: t('overview.charts.billedSeries'),
                    data: billedData,
                    stack: 'A',
                    valueFormatter: formatTooltipMoney,
                  },
                  {
                    id: 'collected-bar',
                    label: t('overview.charts.collectedSeries'),
                    data: collectedData,
                    stack: 'A',
                    valueFormatter: formatTooltipMoney,
                  },
                  {
                    id: 'expenses-bar',
                    label: t('overview.charts.expensesSeries'),
                    data: expensesData,
                    stack: 'A',
                    valueFormatter: formatTooltipMoney,
                  },
                ]}
                height={250}
                margin={{ left: 0, right: 0, top: 20, bottom: 0 }}
                grid={{ horizontal: true }}
                hideLegend
              />
            ) : (
              <ChartEmptyState message={t('overview.charts.noDataYet')} />
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
