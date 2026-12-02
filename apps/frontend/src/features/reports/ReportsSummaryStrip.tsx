import { Box } from '@mui/material';
import type { ReportsSummaryMetrics } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';
import { StatCard } from '../../components/index.ts';

interface ReportsSummaryStripProps {
  summary?: ReportsSummaryMetrics;
  formatMoney: (cents: number) => string;
}

export function ReportsSummaryStrip({ summary, formatMoney }: ReportsSummaryStripProps) {
  const { t } = useTranslation('reports');

  const billed = summary?.totalBilledCents ?? 0;
  const collected = summary?.totalCollectedCents ?? 0;
  const outstanding = summary?.totalOutstandingCents ?? 0;
  const utilities = summary?.totalUtilitiesCents ?? 0;
  const expenses = summary?.totalExpensesCents ?? 0;
  const net = summary?.netOperatingCents ?? 0;
  const rate =
    summary?.collectionRatePercent !== null && summary?.collectionRatePercent !== undefined
      ? `${summary.collectionRatePercent}%`
      : '—';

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
      <StatCard
        label={t('summary.totalBilled')}
        value={formatMoney(billed)}
        tone="primary"
        caption={t('summary.taxAndUtilSub', {
          base: formatMoney(summary?.totalBaseRentCents ?? 0),
          vat: formatMoney(summary?.totalVatCents ?? 0),
          util: formatMoney(utilities),
        })}
      />
      <StatCard
        label={t('summary.collected')}
        value={formatMoney(collected)}
        tone="success"
        chipLabel={rate}
        chipColor={
          summary?.collectionRatePercent !== null &&
          summary?.collectionRatePercent !== undefined &&
          summary.collectionRatePercent >= 85
            ? 'success'
            : 'warning'
        }
        caption={t('summary.rateAndOutstanding', {
          rate,
          outstanding: formatMoney(outstanding),
        })}
      />
      <StatCard
        label={t('summary.utilitiesAndFees')}
        value={formatMoney(utilities)}
        tone="default"
        caption={t('summary.utilityEntriesCount', {
          count: summary?.utilityEntryCount ?? 0,
          wht: formatMoney(summary?.totalWithholdingCents ?? 0),
        })}
      />
      <StatCard
        label={t('summary.expensesAndNet')}
        value={formatMoney(net)}
        tone={net >= 0 ? 'success' : 'warning'}
        caption={t('summary.expensesSub', {
          expenses: formatMoney(expenses),
          late: formatMoney(summary?.totalLateFeesCents ?? 0),
        })}
      />
    </Box>
  );
}
