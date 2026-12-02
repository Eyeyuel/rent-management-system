import { Card, CardContent, Grid, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import type { BuildingMonthlyTrendPoint } from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';

function AreaGradient({ color, id }: { color: string; id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity={0.42} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

export function RevenueChartsSection({
  monthlyTrend,
}: {
  monthlyTrend: BuildingMonthlyTrendPoint[];
}) {
  const { t } = useTranslation('dashboard');
  const theme = useTheme();
  const formatMoney = useFormatMoney();
  const billedGradId = useId();
  const collectedGradId = useId();
  const expensesGradId = useId();

  const months = monthlyTrend.map((point) => point.month);
  const billedData = monthlyTrend.map((point) => fromCents(point.billedCents));
  const collectedData = monthlyTrend.map((point) => fromCents(point.collectedCents));
  const expensesData = monthlyTrend.map((point) => fromCents(point.expensesCents));

  const formatAxisMoney = (value: number | null) =>
    value === null ? '' : formatMoney(Math.round(value * 100));

  const colorPalette = [
    theme.palette.primary.main,
    theme.palette.success.main,
    theme.palette.warning.main,
  ];

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack spacing={0.5} sx={{ mb: 1.5 }}>
              <Typography component="h2" variant="h3">
                {t('overview.charts.cashflowTrendTitle')}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('overview.charts.cashflowTrendSubtitle')}
              </Typography>
            </Stack>
            <LineChart
              colors={colorPalette}
              xAxis={[{ scaleType: 'point', data: months, height: 26 }]}
              yAxis={[{ width: 64 }]}
              series={[
                {
                  id: 'billed',
                  label: t('overview.charts.billedSeries'),
                  data: billedData,
                  area: true,
                  showMark: false,
                  valueFormatter: formatAxisMoney,
                },
                {
                  id: 'collected',
                  label: t('overview.charts.collectedSeries'),
                  data: collectedData,
                  area: true,
                  showMark: false,
                  valueFormatter: formatAxisMoney,
                },
                {
                  id: 'expenses',
                  label: t('overview.charts.expensesSeries'),
                  data: expensesData,
                  area: true,
                  showMark: false,
                  valueFormatter: formatAxisMoney,
                },
              ]}
              height={260}
              margin={{ left: 8, right: 16, top: 20, bottom: 20 }}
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
              <AreaGradient color={theme.palette.primary.main} id={billedGradId} />
              <AreaGradient color={theme.palette.success.main} id={collectedGradId} />
              <AreaGradient color={theme.palette.warning.main} id={expensesGradId} />
            </LineChart>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, lg: 6 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack spacing={0.5} sx={{ mb: 1.5 }}>
              <Typography component="h2" variant="h3">
                {t('overview.charts.monthlyMixTitle')}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('overview.charts.monthlyMixSubtitle')}
              </Typography>
            </Stack>
            <BarChart
              borderRadius={6}
              colors={colorPalette}
              xAxis={[{ scaleType: 'band', categoryGapRatio: 0.45, data: months, height: 26 }]}
              yAxis={[{ width: 64 }]}
              series={[
                {
                  id: 'billed-bar',
                  label: t('overview.charts.billedSeries'),
                  data: billedData,
                  valueFormatter: formatAxisMoney,
                },
                {
                  id: 'collected-bar',
                  label: t('overview.charts.collectedSeries'),
                  data: collectedData,
                  valueFormatter: formatAxisMoney,
                },
                {
                  id: 'expenses-bar',
                  label: t('overview.charts.expensesSeries'),
                  data: expensesData,
                  valueFormatter: formatAxisMoney,
                },
              ]}
              height={260}
              margin={{ left: 8, right: 16, top: 20, bottom: 20 }}
              grid={{ horizontal: true }}
              hideLegend
            />
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
