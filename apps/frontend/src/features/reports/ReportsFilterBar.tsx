import ApartmentIcon from '@mui/icons-material/Apartment';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { Button, Chip, Paper, Stack, TextField } from '@mui/material';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export type DatePresetKey = 'thisMonth' | 'last3Months' | 'last6Months' | 'ytd' | 'last24Months';

function shiftMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getPresetRange(
  preset: DatePresetKey,
  currentMonth: string,
): { fromMonth: string; toMonth: string } {
  switch (preset) {
    case 'thisMonth':
      return { fromMonth: currentMonth, toMonth: currentMonth };
    case 'last3Months':
      return { fromMonth: shiftMonth(currentMonth, -2), toMonth: currentMonth };
    case 'last6Months':
      return { fromMonth: shiftMonth(currentMonth, -5), toMonth: currentMonth };
    case 'ytd':
      return { fromMonth: `${currentMonth.slice(0, 4)}-01`, toMonth: currentMonth };
    case 'last24Months':
      return { fromMonth: shiftMonth(currentMonth, -23), toMonth: currentMonth };
  }
}

interface ReportsFilterBarProps {
  buildingLabel: string;
  allTime: boolean;
  fromMonth: string;
  toMonth: string;
  currentMonth: string;
  onChangeRange: (next: { fromMonth: string; toMonth: string }) => void;
  onSelectAllTime: () => void;
}

export function ReportsFilterBar({
  buildingLabel,
  allTime,
  fromMonth,
  toMonth,
  currentMonth,
  onChangeRange,
  onSelectAllTime,
}: ReportsFilterBarProps) {
  const { t } = useTranslation('reports');

  const activePreset = useMemo<DatePresetKey | null>(() => {
    if (allTime) return null;
    const keys: DatePresetKey[] = ['thisMonth', 'last3Months', 'last6Months', 'ytd'];
    for (const key of keys) {
      const range = getPresetRange(key, currentMonth);
      if (range.fromMonth === fromMonth && range.toMonth === toMonth) {
        return key;
      }
    }
    return null;
  }, [allTime, currentMonth, fromMonth, toMonth]);

  const hasCustomRange = allTime || fromMonth !== currentMonth || toMonth !== currentMonth;
  const presets: DatePresetKey[] = ['thisMonth', 'last3Months', 'last6Months', 'ytd'];

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack
        direction={{ xs: 'column', lg: 'row' }}
        spacing={1.5}
        sx={{
          alignItems: { xs: 'stretch', lg: 'center' },
          justifyContent: 'space-between',
          flexWrap: 'wrap',
        }}
        useFlexGap
      >
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ flexWrap: 'wrap', alignItems: 'center' }}
        >
          <Chip
            icon={<ApartmentIcon fontSize="small" />}
            color="primary"
            variant="outlined"
            label={`${t('filters.buildingScope')}: ${buildingLabel}`}
            sx={{ fontWeight: 600 }}
          />
        </Stack>

        <Stack
          direction="row"
          spacing={1.25}
          useFlexGap
          sx={{ flexWrap: 'wrap', alignItems: 'center' }}
        >
          <Stack
            direction="row"
            spacing={0.75}
            useFlexGap
            sx={{ flexWrap: 'wrap', alignItems: 'center' }}
          >
            {presets.map((preset) => (
              <Chip
                key={preset}
                size="small"
                clickable
                label={t(`datePresets.${preset}`)}
                color={activePreset === preset ? 'primary' : 'default'}
                variant={activePreset === preset ? 'filled' : 'outlined'}
                onClick={() => onChangeRange(getPresetRange(preset, currentMonth))}
              />
            ))}
            <Chip
              size="small"
              clickable
              label={t('datePresets.allTime')}
              color={allTime ? 'primary' : 'default'}
              variant={allTime ? 'filled' : 'outlined'}
              onClick={onSelectAllTime}
            />
          </Stack>

          <TextField
            size="small"
            type="month"
            label={t('filters.fromMonth')}
            value={fromMonth}
            onChange={(e) => {
              const nextFrom = e.target.value || currentMonth;
              onChangeRange({
                fromMonth: nextFrom,
                toMonth: toMonth < nextFrom ? nextFrom : toMonth,
              });
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 145 }}
          />

          <TextField
            size="small"
            type="month"
            label={t('filters.toMonth')}
            value={toMonth}
            onChange={(e) => {
              const nextTo = e.target.value || currentMonth;
              onChangeRange({
                fromMonth: fromMonth > nextTo ? nextTo : fromMonth,
                toMonth: nextTo,
              });
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 145 }}
          />

          <Button
            size="small"
            variant="text"
            startIcon={<RestartAltOutlinedIcon />}
            onClick={() => onChangeRange({ fromMonth: currentMonth, toMonth: currentMonth })}
            disabled={!hasCustomRange}
          >
            {t('filters.reset')}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
