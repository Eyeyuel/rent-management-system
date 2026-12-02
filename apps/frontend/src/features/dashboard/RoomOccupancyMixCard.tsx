import { Box, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import { styled, useTheme } from '@mui/material/styles';
import { useDrawingArea } from '@mui/x-charts/hooks';
import { PieChart } from '@mui/x-charts/PieChart';
import type { BuildingRoomStatusBreakdown } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';

const StyledCenterText = styled('text')(({ theme }) => ({
  textAnchor: 'middle',
  dominantBaseline: 'central',
  fill: theme.palette.text.primary,
}));

function PieCenterLabel({
  primaryText,
  secondaryText,
}: {
  primaryText: string;
  secondaryText: string;
}) {
  const { width, height, left, top } = useDrawingArea();
  const centerX = left + width / 2;
  const centerY = top + height / 2;

  return (
    <>
      <StyledCenterText
        x={centerX}
        y={centerY - 9}
        style={{ fontSize: '1.25rem', fontWeight: 700 }}
      >
        {primaryText}
      </StyledCenterText>
      <StyledCenterText x={centerX} y={centerY + 13} style={{ fontSize: '0.75rem', opacity: 0.72 }}>
        {secondaryText}
      </StyledCenterText>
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
      color: theme.palette.success.main,
      barColor: 'success' as const,
    },
    {
      id: 'vacant',
      label: t('overview.charts.vacant'),
      value: breakdown.vacant,
      pct: totalRooms > 0 ? Math.round((breakdown.vacant / totalRooms) * 100) : 0,
      color: theme.palette.info.main,
      barColor: 'info' as const,
    },
    {
      id: 'maintenance',
      label: t('overview.charts.maintenance'),
      value: breakdown.maintenance,
      pct: totalRooms > 0 ? Math.round((breakdown.maintenance / totalRooms) * 100) : 0,
      color: theme.palette.warning.main,
      barColor: 'warning' as const,
    },
  ];

  const nonZeroRows = rows.filter((row) => row.value > 0);

  const pieData =
    nonZeroRows.length > 0
      ? nonZeroRows.map((row) => ({ label: row.label, value: row.value }))
      : [{ label: t('overview.charts.vacant'), value: 1 }];

  const pieColors =
    nonZeroRows.length > 0
      ? nonZeroRows.map((row) => row.color)
      : [theme.palette.action.disabledBackground];

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent sx={{ p: 2.5 }}>
        <Typography component="h2" variant="h3" gutterBottom>
          {t('overview.charts.roomStatusTitle')}
        </Typography>
        <Box sx={{ display: 'flex', justifyContent: 'center', my: 1 }}>
          <PieChart
            colors={pieColors}
            series={[
              {
                data: pieData,
                innerRadius: 62,
                outerRadius: 86,
                paddingAngle: nonZeroRows.length > 1 ? 3 : 0,
                cornerRadius: nonZeroRows.length > 1 ? 4 : 0,
                highlightScope: { fade: 'global', highlight: 'item' },
              },
            ]}
            width={220}
            height={200}
            margin={{ left: 10, right: 10, top: 10, bottom: 10 }}
            hideLegend
          >
            <PieCenterLabel
              primaryText={String(totalRooms)}
              secondaryText={t('overview.charts.totalRoomsCenter')}
            />
          </PieChart>
        </Box>
        <Stack spacing={1.5}>
          {rows.map((row) => (
            <Stack key={row.id} spacing={0.5}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: row.color,
                      flexShrink: 0,
                    }}
                  />
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {row.label}
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {row.value} ({row.pct}%)
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={row.pct}
                color={row.barColor}
                sx={{ height: 6, borderRadius: 3 }}
              />
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
