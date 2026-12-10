import { Chip, Grid } from '@mui/material';
import type { FinanceOverview } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';
import { StatCard } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';

interface FinanceKpiStripProps {
  overview: FinanceOverview;
}

export function FinanceKpiStrip({ overview }: FinanceKpiStripProps) {
  const { t } = useTranslation('finance');
  const formatMoney = useFormatMoney();

  const collectionRatePercent =
    overview.totalBilledCents > 0
      ? Math.round((overview.totalCollectedCents / overview.totalBilledCents) * 1000) / 10
      : null;

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.totalBilled')}
          value={formatMoney(overview.totalBilledCents)}
          headerBadge={
            <Chip
              size="small"
              variant="outlined"
              label={t('kpi.allTimeBadge')}
              sx={{ height: 20, '& .MuiChip-label': { px: 1, fontSize: '0.7rem' } }}
            />
          }
          caption={t('kpi.excludesFutureCaption')}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.netCollected')}
          value={formatMoney(overview.totalCollectedCents)}
          tone="success"
          headerBadge={
            collectionRatePercent !== null ? (
              <Chip
                size="small"
                color={collectionRatePercent >= 85 ? 'success' : 'warning'}
                label={t('kpi.rateBadge', { rate: collectionRatePercent })}
                sx={{ height: 20, '& .MuiChip-label': { px: 1, fontSize: '0.7rem' } }}
              />
            ) : (
              <Chip
                size="small"
                variant="outlined"
                label={t('kpi.allTimeBadge')}
                sx={{ height: 20, '& .MuiChip-label': { px: 1, fontSize: '0.7rem' } }}
              />
            )
          }
          caption={t('kpi.collectedCaption')}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.outstandingBalance')}
          value={formatMoney(overview.totalOutstandingCents)}
          tone="warning"
          headerBadge={
            <Chip
              size="small"
              color="warning"
              variant="outlined"
              label={t('kpi.dueToTodayBadge')}
              sx={{ height: 20, '& .MuiChip-label': { px: 1, fontSize: '0.7rem' } }}
            />
          }
          caption={
            overview.scheduledFutureCents > 0
              ? t('kpi.scheduledFutureCaption', {
                  amount: formatMoney(overview.scheduledFutureCents),
                  count: overview.scheduledChargeCount,
                })
              : t('kpi.noScheduledFutureCaption')
          }
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.expensesNetOperating')}
          value={formatMoney(overview.netOperatingCents)}
          tone={overview.netOperatingCents >= 0 ? 'primary' : 'warning'}
          headerBadge={
            <Chip
              size="small"
              variant="outlined"
              label={t('kpi.allTimeBadge')}
              sx={{ height: 20, '& .MuiChip-label': { px: 1, fontSize: '0.7rem' } }}
            />
          }
          caption={t('kpi.operatingExpensesCaption', {
            amount: formatMoney(overview.totalExpensesCents),
            count: overview.expenseCount ?? 0,
          })}
        />
      </Grid>
    </Grid>
  );
}
