import {
  Box,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  LinearProgress,
  linearProgressClasses,
  Stack,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { PieChart } from '@mui/x-charts/PieChart';
import type { ExpenseStatementRow } from '@rent/shared-types';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveBrightChartColor } from '../../utils/chart-colors.ts';
import { ReportChartEmptyState, ReportPieCenterLabel } from './report-chart-helpers.tsx';

interface ExpenseCategoryVisualPanelProps {
  categories: ExpenseStatementRow[];
  formatMoney: (cents: number) => string;
}

export function ExpenseCategoryVisualPanel({
  categories,
  formatMoney,
}: ExpenseCategoryVisualPanelProps) {
  const { t } = useTranslation('reports');
  const theme = useTheme();

  const palette = useMemo(
    () => [
      resolveBrightChartColor(theme, 'warning'),
      resolveBrightChartColor(theme, 'primary'),
      resolveBrightChartColor(theme, 'info'),
      resolveBrightChartColor(theme, 'error'),
      resolveBrightChartColor(theme, 'success'),
      resolveBrightChartColor(theme, 'neutral'),
    ],
    [theme],
  );

  const totalAmountCents = useMemo(
    () => categories.reduce((sum, c) => sum + c.totalAmountCents, 0),
    [categories],
  );
  const totalEntryCount = useMemo(
    () => categories.reduce((sum, c) => sum + c.expenseCount, 0),
    [categories],
  );

  const slices = useMemo(
    () =>
      categories
        .filter((c) => c.totalAmountCents > 0)
        .map((c, idx) => ({
          ...c,
          color: palette[idx % palette.length]!,
          pct:
            totalAmountCents > 0
              ? Math.round((c.totalAmountCents / totalAmountCents) * 1000) / 10
              : 0,
        })),
    [categories, palette, totalAmountCents],
  );

  if (categories.length === 0) {
    return (
      <Card variant="outlined">
        <CardContent>
          <ReportChartEmptyState message={t('visuals.noExpensesData')} height={240} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 5 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
                {t('visuals.expenses.donutTitle')}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('visuals.expenses.donutDesc')}
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 1 }}>
              {slices.length > 0 ? (
                <PieChart
                  colors={slices.map((s) => s.color)}
                  margin={{ left: 40, right: 40, top: 20, bottom: 20 }}
                  series={[
                    {
                      data: slices.map((s) => ({ label: s.category, value: s.totalAmountCents })),
                      innerRadius: 62,
                      outerRadius: 86,
                      paddingAngle: slices.length > 1 ? 2 : 0,
                      cornerRadius: 4,
                      valueFormatter: (item) => formatMoney(item.value),
                    },
                  ]}
                  height={220}
                  width={250}
                  hideLegend
                >
                  <ReportPieCenterLabel
                    primaryText={String(totalEntryCount)}
                    secondaryText={t('visuals.expenses.entriesCenter')}
                  />
                </PieChart>
              ) : (
                <ReportChartEmptyState message={t('visuals.noExpensesData')} height={210} />
              )}
            </Box>
          </CardContent>
        </Card>
      </Grid>

      <Grid size={{ xs: 12, lg: 7 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%' }}>
            <Box>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
                {t('visuals.expenses.breakdownTitle')}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('visuals.expenses.breakdownDesc')}
              </Typography>
            </Box>

            <Stack spacing={1.5} sx={{ flexGrow: 1 }}>
              {slices.map((item) => (
                <Stack key={item.category} spacing={0.5}>
                  <Stack
                    direction="row"
                    sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          bgcolor: item.color,
                          flexShrink: 0,
                        }}
                      />
                      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                        {item.category}
                      </Typography>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={t('summary.expenseEntriesShort', { count: item.expenseCount })}
                      />
                    </Stack>
                    <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                      {formatMoney(item.totalAmountCents)}{' '}
                      <Typography component="span" variant="caption" color="text.secondary">
                        ({item.pct}%)
                      </Typography>
                    </Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={item.pct}
                    sx={{
                      height: 7,
                      borderRadius: 99,
                      bgcolor: alpha(item.color, 0.16),
                      [`& .${linearProgressClasses.bar}`]: {
                        bgcolor: item.color,
                        borderRadius: 99,
                      },
                    }}
                  />
                </Stack>
              ))}
            </Stack>

            <Divider />
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {t('summary.operatingExpenses')} ({totalEntryCount})
              </Typography>
              <Typography
                variant="subtitle1"
                className="tabular-nums"
                sx={{ fontWeight: 700, color: 'warning.main' }}
              >
                {formatMoney(totalAmountCents)}
              </Typography>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
