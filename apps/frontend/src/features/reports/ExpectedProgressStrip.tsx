import UnfoldLessIcon from '@mui/icons-material/UnfoldLess';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import { Button, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { ExpectedBuildingGroup } from '@rent/shared-types';
import { useTranslation } from 'react-i18next';
import { type ProportionalBarSlice, ProportionalBarStrip } from './ProportionalBarStrip.tsx';

interface ExpectedProgressStripProps {
  buildings: ExpectedBuildingGroup[];
  totalExpectedCents: number;
  totalCollectedCents: number;
  totalRemainingCents: number;
  collectionRatePercent: number | null;
  formatMoney: (cents: number) => string;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
}

/** Displays Portfolio Collection Progress and optional Expand/Collapse All controls on Tab 3. */
export function ExpectedProgressStrip({
  buildings,
  totalExpectedCents,
  totalCollectedCents,
  totalRemainingCents,
  collectionRatePercent,
  formatMoney,
  onExpandAll,
  onCollapseAll,
}: ExpectedProgressStripProps) {
  const { t } = useTranslation('reports');
  const theme = useTheme();

  if (totalExpectedCents <= 0) {
    return null;
  }

  const collectedPct =
    collectionRatePercent ?? Math.round((totalCollectedCents / totalExpectedCents) * 1000) / 10;
  const remainingPct = Math.max(0, Math.round((100 - collectedPct) * 10) / 10);

  const slices: ProportionalBarSlice[] = [
    {
      key: 'collected',
      legendText: t('management.progressStrip.collectedLegend', {
        amount: formatMoney(totalCollectedCents),
        pct: collectedPct,
      }),
      tooltipTitle: t('management.progressStrip.collectedLegend', {
        amount: formatMoney(totalCollectedCents),
        pct: collectedPct,
      }),
      percent: collectedPct,
      color: theme.palette.success.main,
    },
    {
      key: 'remaining',
      legendText: t('management.progressStrip.remainingLegend', {
        amount: formatMoney(totalRemainingCents),
        pct: remainingPct,
      }),
      tooltipTitle: t('management.progressStrip.remainingLegend', {
        amount: formatMoney(totalRemainingCents),
        pct: remainingPct,
      }),
      percent: remainingPct,
      color: theme.palette.warning.main,
    },
  ];

  const buildingsWithRates = buildings.filter(
    (b): b is ExpectedBuildingGroup & { collectionRatePercent: number } =>
      b.collectionRatePercent !== null,
  );
  const shownRates = buildingsWithRates.slice(0, 4);
  const extraCount = Math.max(0, buildingsWithRates.length - shownRates.length);

  const rateText =
    shownRates.length > 0
      ? [
          ...shownRates.map((b) =>
            t('management.progressStrip.buildingRateItem', {
              name: b.buildingName,
              rate: b.collectionRatePercent,
            }),
          ),
          ...(extraCount > 0
            ? [t('management.progressStrip.moreBuildings', { count: extraCount })]
            : []),
        ].join(' · ')
      : null;

  return (
    <ProportionalBarStrip
      title={t('management.progressStrip.title', { rate: collectedPct })}
      headerRight={
        buildings.length >= 2 && onExpandAll && onCollapseAll ? (
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="text"
              startIcon={<UnfoldMoreIcon fontSize="small" />}
              onClick={onExpandAll}
            >
              {t('management.buildingSummary.expandAll')}
            </Button>
            <Button
              size="small"
              variant="text"
              startIcon={<UnfoldLessIcon fontSize="small" />}
              onClick={onCollapseAll}
            >
              {t('management.buildingSummary.collapseAll')}
            </Button>
          </Stack>
        ) : undefined
      }
      slices={slices}
      footerRight={
        rateText ? (
          <Typography variant="caption" color="text.secondary" className="tabular-nums">
            {rateText}
          </Typography>
        ) : undefined
      }
    />
  );
}
