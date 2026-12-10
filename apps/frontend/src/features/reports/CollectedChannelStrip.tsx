import { useTheme } from '@mui/material/styles';
import type { BankDepositSummaryRow } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';
import { type ProportionalBarSlice, ProportionalBarStrip } from './ProportionalBarStrip.tsx';

const TOP_CHANNEL_SLICE_LIMIT = 5;

interface CollectedChannelStripProps {
  bankBreakdown: BankDepositSummaryRow[];
  rentCollectedCents: number;
  guaranteeCents: number;
  grandTotalCents: number;
  formatMoney: (cents: number) => string;
}

/** Displays proportional payment channel & bank share on Tab 2 (Rent Collected). */
export function CollectedChannelStrip({
  bankBreakdown,
  rentCollectedCents,
  guaranteeCents,
  grandTotalCents,
  formatMoney,
}: CollectedChannelStripProps) {
  const { t } = useTranslation(['reports', 'common']);
  const theme = useTheme();

  if (bankBreakdown.length === 0 || grandTotalCents <= 0) {
    return null;
  }

  const paletteColors = [
    theme.palette.success.main,
    theme.palette.primary.main,
    theme.palette.secondary.main,
    theme.palette.info.main,
    theme.palette.warning.main,
  ];

  const sorted = [...bankBreakdown].sort((a, b) => b.totalCents - a.totalCents);
  const topChannels = sorted.slice(0, TOP_CHANNEL_SLICE_LIMIT);
  const otherChannels = sorted.slice(TOP_CHANNEL_SLICE_LIMIT);

  const resolveChannelLabel = (rawName: string): string => {
    const isMethod = ['CASH', 'BANK_TRANSFER', 'CHECK', 'MOBILE_MONEY'].includes(rawName);
    return isMethod ? t(`common:status.${rawName}`, { defaultValue: rawName }) : rawName;
  };

  const slices: ProportionalBarSlice[] = topChannels.map((ch, idx) => {
    const pct = Math.round((ch.totalCents / grandTotalCents) * 1000) / 10;
    const label = resolveChannelLabel(ch.bankName);
    const text = t('reports:management.portfolioShare.legendItem', {
      name: label,
      percent: pct,
      amount: formatMoney(ch.totalCents),
    });
    return {
      key: ch.bankName,
      legendText: text,
      tooltipTitle: text,
      percent: pct,
      color: paletteColors[idx % paletteColors.length]!,
    };
  });

  if (otherChannels.length > 0) {
    const otherTotalCents = otherChannels.reduce((sum, c) => sum + c.totalCents, 0);
    const otherPct = Math.round((otherTotalCents / grandTotalCents) * 1000) / 10;
    const otherLabel = t('reports:management.channelSplit.otherChannels', {
      count: otherChannels.length,
    });
    slices.push({
      key: '__other_channels__',
      legendText: t('reports:management.portfolioShare.legendItem', {
        name: otherLabel,
        percent: otherPct,
        amount: formatMoney(otherTotalCents),
      }),
      tooltipTitle: `${otherLabel} — ${otherPct}% (${formatMoney(otherTotalCents)})`,
      percent: otherPct,
      color: theme.palette.text.disabled,
    });
  }

  const rentPct = Math.round((rentCollectedCents / grandTotalCents) * 1000) / 10;
  const depositPct = Math.max(0, Math.round((guaranteeCents / grandTotalCents) * 1000) / 10);

  return (
    <ProportionalBarStrip
      title={t('reports:management.channelSplit.title', { total: formatMoney(grandTotalCents) })}
      headerRight={t('reports:management.channelSplit.splitSummary', {
        rentPct,
        depositPct,
      })}
      slices={slices}
    />
  );
}
