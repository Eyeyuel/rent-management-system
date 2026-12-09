import { Box, Card, CardContent, Chip, Stack, Tooltip, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { lineClasses } from '@mui/x-charts/LineChart';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import type {
  ExpenseStatementRow,
  ReportMonthlyTrendPoint,
  ReportsSummaryMetrics,
} from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveBrightChartColor } from '../../utils/chart-colors.ts';
import { formatReportMonthLabel, resolveReportChartLocale } from './report-chart-helpers.tsx';

interface ReportsSummaryStripProps {
  summary?: ReportsSummaryMetrics;
  monthlyTrend?: ReportMonthlyTrendPoint[];
  expenseSummary?: ExpenseStatementRow[];
  formatMoney: (cents: number) => string;
}

function AreaGradient({ color, id }: { color: string; id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity={0.32} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

export function ReportsSummaryStrip({
  summary,
  monthlyTrend = [],
  expenseSummary = [],
  formatMoney,
}: ReportsSummaryStripProps) {
  const { t, i18n } = useTranslation('reports');
  const theme = useTheme();
  const expenseGradId = useId();
  const netGradId = useId();

  const chartLocale = resolveReportChartLocale(i18n.language);

  const baseRent = summary?.totalBaseRentCents ?? 0;
  const vat = summary?.totalVatCents ?? 0;
  const wht = summary?.totalWithholdingCents ?? 0;
  const utilities = summary?.totalUtilitiesCents ?? 0;
  const billed = summary?.totalBilledCents ?? 0;
  const collected = summary?.totalCollectedCents ?? 0;
  const outstanding = summary?.totalOutstandingCents ?? 0;
  const expenses = summary?.totalExpensesCents ?? 0;
  const net = summary?.netOperatingCents ?? 0;
  const rateNum = summary?.collectionRatePercent ?? null;
  const rateLabel = rateNum !== null ? `${rateNum}%` : '—';
  const netMarginNum = collected > 0 ? Math.round((net / collected) * 1000) / 10 : null;

  const billedCaption =
    wht > 0
      ? t('summary.billedBreakdownWithWht', {
          base: formatMoney(baseRent),
          vat: formatMoney(vat),
          wht: formatMoney(wht),
          util: formatMoney(utilities),
        })
      : t('summary.billedBreakdown', {
          base: formatMoney(baseRent),
          vat: formatMoney(vat),
          util: formatMoney(utilities),
        });

  const grossCompositionTotal = baseRent + vat + utilities;
  const billedSegments =
    grossCompositionTotal > 0
      ? [
          {
            key: 'base',
            label: t('columns.baseRent'),
            cents: baseRent,
            pct: (baseRent / grossCompositionTotal) * 100,
            color: resolveBrightChartColor(theme, 'primary'),
          },
          {
            key: 'vat',
            label: t('columns.vat'),
            cents: vat,
            pct: (vat / grossCompositionTotal) * 100,
            color: resolveBrightChartColor(theme, 'info'),
          },
          {
            key: 'util',
            label: t('columns.utilities'),
            cents: utilities,
            pct: (utilities / grossCompositionTotal) * 100,
            color: resolveBrightChartColor(theme, 'warning'),
          },
        ].filter((seg) => seg.cents > 0)
      : [];

  const collectedPct = billed > 0 ? Math.min(100, Math.max(0, (collected / billed) * 100)) : 0;
  const outstandingPct = billed > 0 ? Math.max(0, 100 - collectedPct) : 0;

  const hasMultiMonthTrend = monthlyTrend.length >= 2;
  const includeYear = monthlyTrend.length > 6;
  const trendLabels = monthlyTrend.map((pt) =>
    formatReportMonthLabel(pt.periodMonth, chartLocale, includeYear),
  );
  const expenseSeries = monthlyTrend.map((pt) => fromCents(pt.expensesCents));
  const netSeries = monthlyTrend.map((pt) => fromCents(pt.netOperatingCents));
  const hasExpenseActivity = expenseSeries.some((v) => v > 0);
  const hasNetActivity = netSeries.some((v) => v !== 0);

  const primaryColor = resolveBrightChartColor(theme, 'primary');
  const successColor = resolveBrightChartColor(theme, 'success');
  const warningColor = resolveBrightChartColor(theme, 'warning');
  const infoColor = resolveBrightChartColor(theme, 'info');
  const errorColor = resolveBrightChartColor(theme, 'error');

  const topExpense = expenseSummary[0];
  const topExpenseShare =
    topExpense && expenses > 0 ? Math.round((topExpense.totalAmountCents / expenses) * 100) : null;

  const formatSparkMoney = (val: number | null) =>
    val === null ? '' : formatMoney(Math.round(val * 100));

  const categoryColors = [warningColor, primaryColor, infoColor, errorColor];
  const cashflowScaleMax = Math.max(collected, expenses, 1);

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, 1fr)',
          lg: 'repeat(4, 1fr)',
        },
      }}
    >
      {/* 1. Total Billed */}
      <Card variant="outlined" sx={{ height: '100%' }}>
        <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography component="h2" variant="subtitle2" color="text.secondary">
            {t('summary.totalBilled')}
          </Typography>
          <Typography
            variant="h4"
            component="p"
            className="tabular-nums"
            sx={{ color: 'primary.main' }}
          >
            {formatMoney(billed)}
          </Typography>

          <Box sx={{ mt: 'auto', pt: 0.5 }}>
            <Box
              sx={{
                height: 10,
                borderRadius: 99,
                overflow: 'hidden',
                bgcolor: 'action.hover',
                display: 'flex',
                mb: 0.75,
              }}
            >
              {billedSegments.map((seg) => (
                <Tooltip
                  key={seg.key}
                  title={`${seg.label}: ${formatMoney(seg.cents)} (${Math.round(seg.pct)}%)`}
                  arrow
                >
                  <Box
                    sx={{
                      width: `${seg.pct}%`,
                      bgcolor: seg.color,
                      height: '100%',
                      transition: 'width 200ms ease',
                    }}
                  />
                </Tooltip>
              ))}
            </Box>
            {billedSegments.length > 0 ? (
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mb: 0.5 }}>
                {billedSegments.map((seg) => (
                  <Stack key={seg.key} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Box
                      aria-hidden="true"
                      sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: seg.color }}
                    />
                    <Typography variant="caption" color="text.secondary">
                      {seg.label} {Math.round(seg.pct)}%
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            ) : null}
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {billedCaption}
            </Typography>
          </Box>
        </CardContent>
      </Card>

      {/* 2. Collected */}
      <Card variant="outlined" sx={{ height: '100%' }}>
        <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography component="h2" variant="subtitle2" color="text.secondary">
            {t('summary.collected')}
          </Typography>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
          >
            <Typography
              variant="h4"
              component="p"
              className="tabular-nums"
              sx={{ color: 'success.main' }}
            >
              {formatMoney(collected)}
            </Typography>
            <Chip
              size="small"
              color={rateNum !== null && rateNum >= 85 ? 'success' : 'warning'}
              label={rateLabel}
            />
          </Stack>

          <Box sx={{ mt: 'auto', pt: 0.5 }}>
            <Tooltip
              title={`${t('summary.collected')}: ${formatMoney(collected)} · ${t('columns.outstanding')}: ${formatMoney(outstanding)}`}
              arrow
            >
              <Box
                sx={{
                  height: 10,
                  borderRadius: 99,
                  overflow: 'hidden',
                  bgcolor: 'action.hover',
                  display: 'flex',
                  mb: 0.75,
                }}
              >
                {billed > 0 ? (
                  <>
                    <Box
                      sx={{
                        width: `${collectedPct}%`,
                        bgcolor: successColor,
                        height: '100%',
                        transition: 'width 200ms ease',
                      }}
                    />
                    <Box
                      sx={{
                        width: `${outstandingPct}%`,
                        bgcolor: warningColor,
                        opacity: 0.45,
                        height: '100%',
                      }}
                    />
                  </>
                ) : null}
              </Box>
            </Tooltip>
            <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap', mb: 0.5 }}>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <Box
                  aria-hidden="true"
                  sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: successColor }}
                />
                <Typography variant="caption" color="text.secondary">
                  {t('summary.collected')} {rateNum !== null ? `${rateNum}%` : '—'}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    bgcolor: warningColor,
                    opacity: 0.65,
                  }}
                />
                <Typography variant="caption" color="text.secondary">
                  {t('columns.outstanding')} {billed > 0 ? `${Math.round(outstandingPct)}%` : '—'}
                </Typography>
              </Stack>
            </Stack>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {t('summary.collectedSub', {
                outstanding: formatMoney(outstanding),
                count: summary?.invoiceCount ?? 0,
              })}
            </Typography>
          </Box>
        </CardContent>
      </Card>

      {/* 3. Operating Expenses */}
      <Card variant="outlined" sx={{ height: '100%' }}>
        <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography component="h2" variant="subtitle2" color="text.secondary">
            {t('summary.operatingExpenses')}
          </Typography>
          <Typography
            variant="h4"
            component="p"
            className="tabular-nums"
            sx={{ color: expenses > 0 ? 'warning.main' : 'text.primary' }}
          >
            {formatMoney(expenses)}
          </Typography>

          <Box sx={{ mt: 'auto', pt: 0.5 }}>
            {hasMultiMonthTrend && hasExpenseActivity ? (
              <Box sx={{ width: '100%', height: 42 }}>
                <SparkLineChart
                  color={warningColor}
                  data={expenseSeries}
                  area
                  showHighlight
                  showTooltip
                  valueFormatter={formatSparkMoney}
                  xAxis={{ scaleType: 'band', data: trendLabels }}
                  sx={{
                    [`& .${lineClasses.line}`]: { strokeWidth: 2 },
                    [`& .${lineClasses.area}`]: { fill: `url('#${expenseGradId}')` },
                  }}
                >
                  <AreaGradient color={warningColor} id={expenseGradId} />
                </SparkLineChart>
              </Box>
            ) : expenseSummary.length > 0 && expenses > 0 ? (
              <Box
                sx={{
                  height: 10,
                  borderRadius: 99,
                  overflow: 'hidden',
                  bgcolor: 'action.hover',
                  display: 'flex',
                  mb: 0.75,
                }}
              >
                {expenseSummary.slice(0, 4).map((cat, idx) => {
                  const pct = (cat.totalAmountCents / expenses) * 100;
                  return (
                    <Tooltip
                      key={cat.category}
                      title={`${cat.category}: ${formatMoney(cat.totalAmountCents)} (${Math.round(pct)}%)`}
                      arrow
                    >
                      <Box
                        sx={{
                          width: `${pct}%`,
                          bgcolor: categoryColors[idx % categoryColors.length],
                          height: '100%',
                        }}
                      />
                    </Tooltip>
                  );
                })}
              </Box>
            ) : (
              <Box sx={{ height: 10, borderRadius: 99, bgcolor: 'action.hover', mb: 0.75 }} />
            )}

            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {topExpense && topExpenseShare !== null
                ? t('summary.expenseEntriesTopCategory', {
                    count: summary?.expenseEntryCount ?? 0,
                    category: topExpense.category,
                    pct: topExpenseShare,
                  })
                : t('summary.expenseEntriesCount', {
                    count: summary?.expenseEntryCount ?? 0,
                  })}
            </Typography>
          </Box>
        </CardContent>
      </Card>

      {/* 4. Net Operating */}
      <Card variant="outlined" sx={{ height: '100%' }}>
        <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography component="h2" variant="subtitle2" color="text.secondary">
            {t('summary.netOperating')}
          </Typography>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
          >
            <Typography
              variant="h4"
              component="p"
              className="tabular-nums"
              sx={{ color: net >= 0 ? 'success.main' : 'warning.main' }}
            >
              {formatMoney(net)}
            </Typography>
            {netMarginNum !== null ? (
              <Chip
                size="small"
                color={net >= 0 ? 'success' : 'warning'}
                variant="outlined"
                label={`${netMarginNum}%`}
              />
            ) : null}
          </Stack>

          <Box sx={{ mt: 'auto', pt: 0.5 }}>
            {hasMultiMonthTrend && hasNetActivity ? (
              <Box sx={{ width: '100%', height: 42 }}>
                <SparkLineChart
                  color={net >= 0 ? successColor : warningColor}
                  data={netSeries}
                  area
                  showHighlight
                  showTooltip
                  valueFormatter={formatSparkMoney}
                  xAxis={{ scaleType: 'band', data: trendLabels }}
                  sx={{
                    [`& .${lineClasses.line}`]: { strokeWidth: 2 },
                    [`& .${lineClasses.area}`]: { fill: `url('#${netGradId}')` },
                  }}
                >
                  <AreaGradient color={net >= 0 ? successColor : warningColor} id={netGradId} />
                </SparkLineChart>
              </Box>
            ) : (
              <Stack spacing={0.5} sx={{ mb: 0.5 }}>
                <Tooltip title={`${t('summary.collected')}: ${formatMoney(collected)}`} arrow>
                  <Box
                    sx={{
                      height: 5,
                      borderRadius: 99,
                      bgcolor: 'action.hover',
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        width: `${collected > 0 ? Math.max(4, (collected / cashflowScaleMax) * 100) : 0}%`,
                        height: '100%',
                        bgcolor: successColor,
                      }}
                    />
                  </Box>
                </Tooltip>
                <Tooltip
                  title={`${t('summary.operatingExpenses')}: ${formatMoney(expenses)}`}
                  arrow
                >
                  <Box
                    sx={{
                      height: 5,
                      borderRadius: 99,
                      bgcolor: 'action.hover',
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        width: `${expenses > 0 ? Math.max(4, (expenses / cashflowScaleMax) * 100) : 0}%`,
                        height: '100%',
                        bgcolor: warningColor,
                      }}
                    />
                  </Box>
                </Tooltip>
              </Stack>
            )}
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              {t('summary.netOperatingSub')}
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
