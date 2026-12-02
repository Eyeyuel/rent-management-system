import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import LinearProgress, { linearProgressClasses } from '@mui/material/LinearProgress';
import { alpha, styled, useTheme } from '@mui/material/styles';
import { useDrawingArea } from '@mui/x-charts/hooks';
import { PieChart } from '@mui/x-charts/PieChart';
import type { BuildingRoomStatusBreakdown } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';
import { resolveBrightChartColor } from './chart-colors.ts';

const StyledText = styled('text', {
  shouldForwardProp: (prop) => prop !== 'variant',
})<{ variant: 'primary' | 'secondary' }>(({ theme }) => ({
  textAnchor: 'middle',
  dominantBaseline: 'central',
  fill: (theme.vars ?? theme).palette.text.secondary,
  variants: [
    {
      props: { variant: 'primary' },
      style: {
        fontSize: theme.typography.h5.fontSize,
        fontWeight: theme.typography.h5.fontWeight,
        fill: (theme.vars ?? theme).palette.text.primary,
      },
    },
    {
      props: ({ variant }) => variant !== 'primary',
      style: {
        fontSize: theme.typography.body2.fontSize,
        fontWeight: theme.typography.body2.fontWeight,
      },
    },
  ],
}));

function PieCenterLabel({
  primaryText,
  secondaryText,
}: {
  primaryText: string;
  secondaryText: string;
}) {
  const { width, height, left, top } = useDrawingArea();
  const primaryY = top + height / 2 - 10;
  const secondaryY = primaryY + 24;

  return (
    <>
      <StyledText variant="primary" x={left + width / 2} y={primaryY}>
        {primaryText}
      </StyledText>
      <StyledText variant="secondary" x={left + width / 2} y={secondaryY}>
        {secondaryText}
      </StyledText>
    </>
  );
}

export function RoomOccupancyMixCard({ breakdown }: { breakdown: BuildingRoomStatusBreakdown }) {
  const { t } = useTranslation('dashboard');
  const theme = useTheme();
  const totalRooms = breakdown.occupied + breakdown.vacant + breakdown.maintenance;

  const rows = [
    {
      id: 'occupied',
      label: t('overview.charts.occupied'),
      value: breakdown.occupied,
      pct: totalRooms > 0 ? Math.round((breakdown.occupied / totalRooms) * 100) : 0,
      color: resolveBrightChartColor(theme, 'success'),
    },
    {
      id: 'vacant',
      label: t('overview.charts.vacant'),
      value: breakdown.vacant,
      pct: totalRooms > 0 ? Math.round((breakdown.vacant / totalRooms) * 100) : 0,
      color: resolveBrightChartColor(theme, 'info'),
    },
    {
      id: 'maintenance',
      label: t('overview.charts.maintenance'),
      value: breakdown.maintenance,
      pct: totalRooms > 0 ? Math.round((breakdown.maintenance / totalRooms) * 100) : 0,
      color: resolveBrightChartColor(theme, 'warning'),
    },
  ];

  const nonZeroRows = rows.filter((row) => row.value > 0);
  const pieData = nonZeroRows.map((row) => ({ label: row.label, value: row.value }));
  const pieColors = nonZeroRows.map((row) => row.color);

  return (
    <Card
      variant="outlined"
      sx={{ display: 'flex', flexDirection: 'column', gap: '8px', flexGrow: 1, height: '100%' }}
    >
      <CardContent>
        <Typography component="h2" variant="subtitle2">
          {t('overview.charts.roomStatusTitle')}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 1 }}>
          {totalRooms > 0 ? (
            <PieChart
              colors={pieColors}
              margin={{ left: 80, right: 80, top: 80, bottom: 80 }}
              series={[
                {
                  data: pieData,
                  innerRadius: 75,
                  outerRadius: 100,
                  paddingAngle: nonZeroRows.length > 1 ? 2 : 0,
                  cornerRadius: 4,
                  highlightScope: { fade: 'global', highlight: 'item' },
                },
              ]}
              height={260}
              width={260}
              hideLegend
            >
              <PieCenterLabel
                primaryText={String(totalRooms)}
                secondaryText={t('overview.charts.totalRoomsCenter')}
              />
            </PieChart>
          ) : (
            <Box
              sx={{
                width: 200,
                height: 200,
                my: '30px',
                borderRadius: '50%',
                border: '24px solid',
                borderColor: 'action.hover',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography variant="h5" color="text.primary">
                0
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t('overview.charts.totalRoomsCenter')}
              </Typography>
            </Box>
          )}
        </Box>
        {rows.map((row, index) => (
          <Stack
            key={row.id}
            direction="row"
            sx={{ alignItems: 'center', gap: 2, pb: index < rows.length - 1 ? 2 : 0 }}
          >
            <Box
              aria-hidden="true"
              sx={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                bgcolor: row.color,
                flexShrink: 0,
              }}
            />
            <Stack sx={{ gap: 1, flexGrow: 1 }}>
              <Stack
                direction="row"
                sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}
              >
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {row.label}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
                >
                  {row.value} ({row.pct}%)
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                aria-label={row.label}
                value={row.pct}
                sx={{
                  height: 6,
                  borderRadius: 999,
                  backgroundColor: alpha(row.color, 0.16),
                  [`& .${linearProgressClasses.bar}`]: {
                    borderRadius: 999,
                    backgroundColor: row.color,
                  },
                }}
              />
            </Stack>
          </Stack>
        ))}
      </CardContent>
    </Card>
  );
}
