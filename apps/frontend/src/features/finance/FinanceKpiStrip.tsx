import { Grid } from '@mui/material';
import type { FinanceOverview } from '@rent/shared-types';
import { formatCents } from '@rent/shared-utils';
import { StatCard } from '../../components/index.ts';

interface FinanceKpiStripProps {
  overview: FinanceOverview;
}

export function FinanceKpiStrip({ overview }: FinanceKpiStripProps) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard label="Total Billed" value={formatCents(overview.totalBilledCents)} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label="Net Collected"
          value={formatCents(overview.totalCollectedCents)}
          tone="success"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label="Outstanding Balance"
          value={formatCents(overview.totalOutstandingCents)}
          tone="warning"
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <StatCard
          label="Expenses / Net Operating"
          value={formatCents(overview.netOperatingCents)}
          tone="primary"
        />
      </Grid>
    </Grid>
  );
}
