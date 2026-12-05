import { Grid } from '@mui/material';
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

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard label={t('kpi.totalBilled')} value={formatMoney(overview.totalBilledCents)} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.netCollected')}
          value={formatMoney(overview.totalCollectedCents)}
          tone="success"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.outstandingBalance')}
          value={formatMoney(overview.totalOutstandingCents)}
          tone="warning"
          caption={
            overview.scheduledFutureCents > 0
              ? t('kpi.scheduledFutureCaption', {
                  amount: formatMoney(overview.scheduledFutureCents),
                  count: overview.scheduledChargeCount,
                })
              : undefined
          }
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label={t('kpi.expensesNetOperating')}
          value={formatMoney(overview.netOperatingCents)}
          tone="primary"
        />
      </Grid>
    </Grid>
  );
}
