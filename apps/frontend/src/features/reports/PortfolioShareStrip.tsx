import { useTheme } from '@mui/material/styles';
import type { UncollectedBuildingGroup } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';
import { type ProportionalBarSlice, ProportionalBarStrip } from './ProportionalBarStrip.tsx';

const TOP_BUILDING_SLICE_LIMIT = 5;

interface PortfolioShareStripProps {
  buildings: UncollectedBuildingGroup[];
  grandTotalCents: number;
  formatMoney: (cents: number) => string;
  onSelectBuilding?: (buildingId: string) => void;
}

/**
 * Displays proportional uncollected share across buildings on Tab 1.
 * Automatically hides when 0–1 building is shown, sorts highest balance first,
 * and groups buildings past the top 5 into an "Other" bucket.
 */
export function PortfolioShareStrip({
  buildings,
  grandTotalCents,
  formatMoney,
  onSelectBuilding,
}: PortfolioShareStripProps) {
  const { t } = useTranslation('reports');
  const theme = useTheme();

  if (buildings.length <= 1 || grandTotalCents <= 0) {
    return null;
  }

  const paletteColors = [
    theme.palette.primary.main,
    theme.palette.error.main,
    theme.palette.warning.main,
    theme.palette.info.main,
    theme.palette.secondary.main,
  ];

  const sorted = [...buildings].sort((a, b) => b.totalCents - a.totalCents);
  const topBuildings = sorted.slice(0, TOP_BUILDING_SLICE_LIMIT);
  const otherBuildings = sorted.slice(TOP_BUILDING_SLICE_LIMIT);

  const slices: ProportionalBarSlice[] = topBuildings.map((b, idx) => {
    const pct = Math.round((b.totalCents / grandTotalCents) * 1000) / 10;
    const text = t('management.portfolioShare.legendItem', {
      name: b.buildingName,
      percent: pct,
      amount: formatMoney(b.totalCents),
    });
    return {
      key: b.buildingId,
      legendText: text,
      tooltipTitle: text,
      percent: pct,
      color: paletteColors[idx % paletteColors.length]!,
      onClick: onSelectBuilding ? () => onSelectBuilding(b.buildingId) : undefined,
    };
  });

  if (otherBuildings.length > 0) {
    const otherTotalCents = otherBuildings.reduce((sum, b) => sum + b.totalCents, 0);
    const otherPct = Math.round((otherTotalCents / grandTotalCents) * 1000) / 10;
    const otherLabel = t('management.portfolioShare.otherGroup', { count: otherBuildings.length });
    const otherDetails = otherBuildings
      .map((b) => `${b.buildingName}: ${formatMoney(b.totalCents)}`)
      .join(' · ');
    const firstOtherId = otherBuildings[0]?.buildingId;

    slices.push({
      key: '__other__',
      legendText: t('management.portfolioShare.legendItem', {
        name: otherLabel,
        percent: otherPct,
        amount: formatMoney(otherTotalCents),
      }),
      tooltipTitle: `${otherLabel} — ${otherPct}% (${formatMoney(otherTotalCents)}): ${otherDetails}`,
      percent: otherPct,
      color: theme.palette.text.disabled,
      onClick: firstOtherId && onSelectBuilding ? () => onSelectBuilding(firstOtherId) : undefined,
    });
  }

  return (
    <ProportionalBarStrip
      title={t('management.portfolioShare.title', { total: formatMoney(grandTotalCents) })}
      headerRight={t('management.portfolioShare.hint')}
      slices={slices}
    />
  );
}
