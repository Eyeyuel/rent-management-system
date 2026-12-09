import {
  Box,
  Card,
  CardContent,
  Grid,
  LinearProgress,
  linearProgressClasses,
  Stack,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { PieChart } from '@mui/x-charts/PieChart';
import type { OccupancyReportRow, UnitPerformanceRow } from '@rent/shared-types';
import { formatFloorShortCode } from '@rent/shared-utils';
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveBrightChartColor } from '../../utils/chart-colors.ts';
import { ReportChartEmptyState, ReportPieCenterLabel } from './report-chart-helpers.tsx';

interface OccupancyVisualPanelProps {
  occupancy: OccupancyReportRow[];
  unitPerformance: UnitPerformanceRow[];
  liveBadge?: ReactNode;
  formatMoney: (cents: number) => string;
}

export function OccupancyVisualPanel({
  occupancy,
  unitPerformance,
  liveBadge,
  formatMoney,
}: OccupancyVisualPanelProps) {
  const { t } = useTranslation('reports');
  const theme = useTheme();

  const summary = useMemo(() => {
    const agg = occupancy.reduce(
      (acc, r) => ({
        totalRooms: acc.totalRooms + r.totalRooms,
        occupiedRooms: acc.occupiedRooms + r.occupiedRooms,
        vacantRooms: acc.vacantRooms + r.vacantRooms,
        maintenanceRooms: acc.maintenanceRooms + r.maintenanceRooms,
        monthlyPotentialCents: acc.monthlyPotentialCents + r.monthlyPotentialCents,
        activeContractRentCents: acc.activeContractRentCents + r.activeContractRentCents,
        totalSizeSqm: acc.totalSizeSqm + r.totalSizeSqm,
        occupiedSizeSqm: acc.occupiedSizeSqm + r.occupiedSizeSqm,
      }),
      {
        totalRooms: 0,
        occupiedRooms: 0,
        vacantRooms: 0,
        maintenanceRooms: 0,
        monthlyPotentialCents: 0,
        activeContractRentCents: 0,
        totalSizeSqm: 0,
        occupiedSizeSqm: 0,
      },
    );
    const rate =
      agg.totalRooms > 0 ? Math.round((agg.occupiedRooms / agg.totalRooms) * 1000) / 10 : 0;
    const areaPct =
      agg.totalSizeSqm > 0 ? Math.round((agg.occupiedSizeSqm / agg.totalSizeSqm) * 1000) / 10 : 0;
    return { ...agg, occupancyRatePercent: rate, areaPercent: areaPct };
  }, [occupancy]);

  const floorBreakdown = useMemo(() => {
    const byFloor = new Map<
      number,
      {
        floor: number;
        totalRooms: number;
        occupiedRooms: number;
        vacantRooms: number;
        maintenanceRooms: number;
        totalSizeSqm: number;
        potentialCents: number;
      }
    >();

    for (const unit of unitPerformance) {
      const existing = byFloor.get(unit.floor) ?? {
        floor: unit.floor,
        totalRooms: 0,
        occupiedRooms: 0,
        vacantRooms: 0,
        maintenanceRooms: 0,
        totalSizeSqm: 0,
        potentialCents: 0,
      };
      existing.totalRooms += 1;
      if (unit.status === 'OCCUPIED') existing.occupiedRooms += 1;
      else if (unit.status === 'MAINTENANCE') existing.maintenanceRooms += 1;
      else existing.vacantRooms += 1;
      existing.totalSizeSqm += unit.sizeSqm ?? 0;
      existing.potentialCents += unit.monthlyRateCents;
      byFloor.set(unit.floor, existing);
    }

    return Array.from(byFloor.values()).sort((a, b) => a.floor - b.floor);
  }, [unitPerformance]);

  const vacantPotentialCents = useMemo(
    () =>
      unitPerformance
        .filter((u) => u.status === 'VACANT')
        .reduce((sum, u) => sum + u.monthlyRateCents, 0),
    [unitPerformance],
  );

  const successColor = resolveBrightChartColor(theme, 'success');
  const infoColor = resolveBrightChartColor(theme, 'info');
  const warningColor = resolveBrightChartColor(theme, 'warning');
  const primaryColor = resolveBrightChartColor(theme, 'primary');

  const statusRows = [
    {
      id: 'occupied',
      label: t('columns.occupied'),
      value: summary.occupiedRooms,
      pct:
        summary.totalRooms > 0 ? Math.round((summary.occupiedRooms / summary.totalRooms) * 100) : 0,
      color: successColor,
    },
    {
      id: 'vacant',
      label: t('columns.vacant'),
      value: summary.vacantRooms,
      pct:
        summary.totalRooms > 0 ? Math.round((summary.vacantRooms / summary.totalRooms) * 100) : 0,
      color: infoColor,
    },
    {
      id: 'maintenance',
      label: t('columns.maintenanceShort'),
      value: summary.maintenanceRooms,
      pct:
        summary.totalRooms > 0
          ? Math.round((summary.maintenanceRooms / summary.totalRooms) * 100)
          : 0,
      color: warningColor,
    },
  ];

  const pieSlices = statusRows.filter((r) => r.value > 0);
  const rentCapturePct =
    summary.monthlyPotentialCents > 0
      ? Math.min(
          100,
          Math.round((summary.activeContractRentCents / summary.monthlyPotentialCents) * 1000) / 10,
        )
      : 0;

  if (occupancy.length === 0) {
    return (
      <Card variant="outlined">
        <CardContent>
          <ReportChartEmptyState message={t('visuals.noOccupancyData')} height={240} />
        </CardContent>
      </Card>
    );
  }

  return (
    <Grid container spacing={2}>
      {/* Left: Room Occupancy Donut & Status Breakdown */}
      <Grid size={{ xs: 12, lg: 5 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}
            >
              <Box>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t('visuals.occupancy.mixTitle')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('visuals.occupancy.mixDesc', { count: summary.totalRooms })}
                </Typography>
              </Box>
              {liveBadge}
            </Stack>

            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              {summary.totalRooms > 0 ? (
                <PieChart
                  colors={pieSlices.map((s) => s.color)}
                  margin={{ left: 40, right: 40, top: 20, bottom: 20 }}
                  series={[
                    {
                      data: pieSlices.map((s) => ({ label: s.label, value: s.value })),
                      innerRadius: 64,
                      outerRadius: 88,
                      paddingAngle: pieSlices.length > 1 ? 2 : 0,
                      cornerRadius: 4,
                    },
                  ]}
                  height={210}
                  width={240}
                  hideLegend
                >
                  <ReportPieCenterLabel
                    primaryText={`${summary.occupancyRatePercent}%`}
                    secondaryText={`${summary.occupiedRooms} / ${summary.totalRooms}`}
                  />
                </PieChart>
              ) : (
                <ReportChartEmptyState message={t('visuals.noOccupancyData')} height={200} />
              )}
            </Box>

            <Stack spacing={1.5}>
              {statusRows.map((row) => (
                <Stack key={row.id} direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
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
                  <Stack sx={{ gap: 0.5, flexGrow: 1 }}>
                    <Stack
                      direction="row"
                      sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {row.label}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" className="tabular-nums">
                        {row.value} ({row.pct}%)
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={row.pct}
                      sx={{
                        height: 6,
                        borderRadius: 99,
                        bgcolor: alpha(row.color, 0.16),
                        [`& .${linearProgressClasses.bar}`]: {
                          bgcolor: row.color,
                          borderRadius: 99,
                        },
                      }}
                    />
                  </Stack>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Grid>

      {/* Right: Rent Potential & Floor-by-Floor Occupancy */}
      <Grid size={{ xs: 12, lg: 7 }}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
                {t('visuals.occupancy.capacityTitle')}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('visuals.occupancy.capacityDesc')}
              </Typography>
            </Box>

            <Box
              sx={{
                display: 'grid',
                gap: 1.5,
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
              }}
            >
              <Box sx={{ p: 1.5, borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="caption" color="text.secondary">
                  {t('columns.activeMonthlyRent')}
                </Typography>
                <Typography
                  variant="h6"
                  className="tabular-nums"
                  sx={{ color: 'success.main', fontWeight: 700, mt: 0.25 }}
                >
                  {formatMoney(summary.activeContractRentCents)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('visuals.occupancy.ofPotentialPct', { pct: rentCapturePct })}
                </Typography>
              </Box>

              <Box sx={{ p: 1.5, borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="caption" color="text.secondary">
                  {t('columns.potentialRent')}
                </Typography>
                <Typography
                  variant="h6"
                  className="tabular-nums"
                  sx={{ fontWeight: 700, mt: 0.25 }}
                >
                  {formatMoney(summary.monthlyPotentialCents)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('visuals.occupancy.vacantPotential', {
                    amount: formatMoney(vacantPotentialCents),
                  })}
                </Typography>
              </Box>

              <Box sx={{ p: 1.5, borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="caption" color="text.secondary">
                  {t('visuals.occupancy.occupiedArea')}
                </Typography>
                <Typography
                  variant="h6"
                  className="tabular-nums"
                  sx={{ fontWeight: 700, mt: 0.25 }}
                >
                  {summary.occupiedSizeSqm.toLocaleString()} /{' '}
                  {summary.totalSizeSqm.toLocaleString()} m²
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('visuals.occupancy.areaUtilizedPct', { pct: summary.areaPercent })}
                </Typography>
              </Box>
            </Box>

            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                {t('visuals.occupancy.floorBreakdownTitle')}
              </Typography>
              {floorBreakdown.length > 0 ? (
                <Stack spacing={1.25}>
                  {floorBreakdown.map((fl) => {
                    const pct =
                      fl.totalRooms > 0 ? Math.round((fl.occupiedRooms / fl.totalRooms) * 100) : 0;
                    return (
                      <Stack key={fl.floor} spacing={0.5}>
                        <Stack
                          direction="row"
                          sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
                        >
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {t('filters.floorOption', { floor: fl.floor })} (
                            {formatFloorShortCode(fl.floor)})
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            className="tabular-nums"
                          >
                            {fl.occupiedRooms}/{fl.totalRooms} {t('columns.occupied').toLowerCase()}{' '}
                            · {Math.round(fl.totalSizeSqm * 100) / 100} m² ·{' '}
                            {formatMoney(fl.potentialCents)}
                          </Typography>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          value={pct}
                          sx={{
                            height: 7,
                            borderRadius: 99,
                            bgcolor: alpha(primaryColor, 0.14),
                            [`& .${linearProgressClasses.bar}`]: {
                              bgcolor: primaryColor,
                              borderRadius: 99,
                            },
                          }}
                        />
                      </Stack>
                    );
                  })}
                </Stack>
              ) : (
                <ReportChartEmptyState message={t('visuals.noOccupancyData')} height={140} />
              )}
            </Box>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}
