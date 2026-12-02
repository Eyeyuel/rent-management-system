import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { lineClasses } from '@mui/x-charts/LineChart';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveBrightChartColor } from './chart-colors.ts';

export interface DashboardKpiCardProps {
  title: string;
  value: string;
  subtitle: string;
  badgeText?: string;
  badgeColor?: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info';
  trendColor?: 'primary' | 'success' | 'warning' | 'error' | 'neutral';
  sparklineData: number[];
  sparklineLabels?: string[];
  valueFormatter?: (value: number | null) => string;
}

function AreaGradient({ color, id }: { color: string; id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity={0.3} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
}

export function DashboardKpiCard({
  title,
  value,
  subtitle,
  badgeText,
  badgeColor = 'default',
  trendColor = 'primary',
  sparklineData,
  sparklineLabels,
  valueFormatter,
}: DashboardKpiCardProps) {
  const { t } = useTranslation('dashboard');
  const theme = useTheme();
  const gradientId = useId();
  const chartColor = resolveBrightChartColor(theme, trendColor);

  const hasSparkline = sparklineData.length >= 2;
  const hasLabels = Boolean(sparklineLabels && sparklineLabels.length === sparklineData.length);

  return (
    <Card variant="outlined" sx={{ height: '100%', flexGrow: 1 }}>
      <CardContent>
        <Typography component="h2" variant="subtitle2" gutterBottom noWrap>
          {title}
        </Typography>
        <Stack direction="column" sx={{ justifyContent: 'space-between', flexGrow: 1, gap: 1 }}>
          <Stack sx={{ justifyContent: 'space-between' }}>
            <Stack
              direction="row"
              spacing={1}
              sx={{ justifyContent: 'space-between', alignItems: 'center' }}
            >
              <Typography
                variant="h4"
                component="p"
                sx={{ fontVariantNumeric: 'tabular-nums' }}
                noWrap
              >
                {value}
              </Typography>
              {badgeText ? <Chip size="small" color={badgeColor} label={badgeText} /> : null}
            </Stack>
            <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
              {subtitle}
            </Typography>
          </Stack>
          <Box sx={{ width: '100%', height: 50, display: 'flex', alignItems: 'center' }}>
            {hasSparkline ? (
              <SparkLineChart
                color={chartColor}
                data={sparklineData}
                area
                showHighlight
                showTooltip
                valueFormatter={valueFormatter}
                xAxis={hasLabels ? { scaleType: 'band', data: sparklineLabels } : undefined}
                sx={{
                  [`& .${lineClasses.line}`]: {
                    strokeWidth: 2.25,
                  },
                  [`& .${lineClasses.area}`]: {
                    fill: `url('#${gradientId}')`,
                  },
                }}
              >
                <AreaGradient color={chartColor} id={gradientId} />
              </SparkLineChart>
            ) : (
              <Typography variant="caption" color="text.secondary">
                {t('overview.charts.noDataYet')}
              </Typography>
            )}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}
