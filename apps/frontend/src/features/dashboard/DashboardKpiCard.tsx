import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { useId } from 'react';

export interface DashboardKpiCardProps {
  title: string;
  value: string;
  subtitle: string;
  badgeText?: string;
  badgeColor?: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info';
  trendColor?: 'primary' | 'success' | 'warning' | 'error';
  sparklineData: number[];
  sparklineLabels?: string[];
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

export function DashboardKpiCard({
  title,
  value,
  subtitle,
  badgeText,
  badgeColor = 'default',
  trendColor = 'primary',
  sparklineData,
  sparklineLabels,
}: DashboardKpiCardProps) {
  const theme = useTheme();
  const gradientId = useId();

  const chartColor =
    trendColor === 'success'
      ? theme.palette.success.main
      : trendColor === 'warning'
        ? theme.palette.warning.main
        : trendColor === 'error'
          ? theme.palette.error.main
          : theme.palette.primary.main;

  const safeData = sparklineData.length > 1 ? sparklineData : [0, 0];

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent sx={{ p: 2.25 }}>
        <Typography component="h2" variant="subtitle2" color="text.secondary" gutterBottom noWrap>
          {title}
        </Typography>
        <Stack direction="column" spacing={1} sx={{ justifyContent: 'space-between' }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Typography variant="h4" component="p" sx={{ fontWeight: 700 }} noWrap>
              {value}
            </Typography>
            {badgeText ? (
              <Chip size="small" color={badgeColor} variant="outlined" label={badgeText} />
            ) : null}
          </Stack>
          <Typography variant="caption" color="text.secondary" noWrap>
            {subtitle}
          </Typography>
          <Box sx={{ width: '100%', height: 48 }}>
            <SparkLineChart
              color={chartColor}
              data={safeData}
              area
              showHighlight
              showTooltip
              xAxis={
                sparklineLabels && sparklineLabels.length === safeData.length
                  ? { scaleType: 'band', data: sparklineLabels }
                  : undefined
              }
              sx={{
                '& .MuiAreaElement-root': {
                  fill: `url(#${gradientId})`,
                },
              }}
            >
              <AreaGradient color={chartColor} id={gradientId} />
            </SparkLineChart>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}
