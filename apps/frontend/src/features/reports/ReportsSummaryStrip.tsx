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

  const baseRent = summary?.totalBaseRentCents ?? 0;
  const vat = summary?.totalVatCents ?? 0;
  const wht = summary?.totalWithholdingCents ?? 0;
  const utilities = summary?.totalUtilitiesCents ?? 0;
  const billed = summary?.totalBilledCents ?? 0;
  const collected = summary?.totalCollectedCents ?? 0;
  const outstanding = summary?.totalOutstandingCents ?? 0;
  const expenses = summary?.totalExpensesCents ?? 0;
  const net = summary?.netOperatingCents ?? 0;
  const rate =
    summary?.collectionRatePercent !== null && summary?.collectionRatePercent !== undefined
      ? `${summary.collectionRatePercent}%`
      : '—';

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
        caption={billedCaption}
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
        caption={t('summary.collectedSub', {
          outstanding: formatMoney(outstanding),
          count: summary?.invoiceCount ?? 0,
        })}
      />
      <StatCard
        label={t('summary.operatingExpenses')}
        value={formatMoney(expenses)}
        tone={expenses > 0 ? 'warning' : 'default'}
        caption={t('summary.expenseEntriesCount', {
          count: summary?.expenseEntryCount ?? 0,
        })}
      />
      <StatCard
        label={t('summary.netOperating')}
        value={formatMoney(net)}
        tone={net >= 0 ? 'success' : 'warning'}
        caption={t('summary.netOperatingSub')}
      />
    </Box>
  );
}
