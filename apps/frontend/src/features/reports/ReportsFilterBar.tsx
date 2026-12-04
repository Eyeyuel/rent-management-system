import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { Box, Button, Chip, MenuItem, Paper, Stack, TextField } from '@mui/material';
import type { LeaseStatus, ReportFilterOptions } from '@rent/shared-types';
import { formatFloorDisplayName, formatFloorShortCode } from '@rent/shared-utils';
import type { ReportFilterInput } from '@rent/shared-validation';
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
  filters: ReportFilterInput;
  currentMonth: string;
  defaultBuildingId?: string;
  filterOptions?: ReportFilterOptions;
  onChange: (next: ReportFilterInput) => void;
}

export function ReportsFilterBar({
  filters,
  currentMonth,
  defaultBuildingId,
  filterOptions,
  onChange,
}: ReportsFilterBarProps) {
  const { t, i18n } = useTranslation(['reports', 'buildings']);
  const lang = i18n.language === 'am' ? 'am' : i18n.language === 'ti' ? 'ti' : 'en';

  const fromMonth = filters.fromMonth || filters.month || currentMonth;
  const toMonth = filters.toMonth || filters.month || fromMonth;

  const activePreset = useMemo<DatePresetKey | null>(() => {
    const keys: DatePresetKey[] = [
      'thisMonth',
      'last3Months',
      'last6Months',
      'ytd',
      'last24Months',
    ];
    for (const key of keys) {
      const range = getPresetRange(key, currentMonth);
      if (range.fromMonth === fromMonth && range.toMonth === toMonth) {
        return key;
      }
    }
    return null;
  }, [currentMonth, fromMonth, toMonth]);

  const availableFloors = useMemo(() => {
    if (!filterOptions) return [];
    const rooms = filters.buildingId
      ? filterOptions.rooms.filter((r) => r.buildingId === filters.buildingId)
      : filterOptions.rooms;
    return Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b);
  }, [filterOptions, filters.buildingId]);

  const availableRooms = useMemo(() => {
    if (!filterOptions) return [];
    return filterOptions.rooms.filter((r) => {
      if (filters.buildingId && r.buildingId !== filters.buildingId) return false;
      if (filters.floor !== undefined && r.floor !== filters.floor) return false;
      return true;
    });
  }, [filterOptions, filters.buildingId, filters.floor]);

  const availableLeases = useMemo(() => {
    if (!filterOptions) return [];
    return filterOptions.leases.filter((l) => {
      if (filters.buildingId && l.buildingId !== filters.buildingId) return false;
      if (filters.floor !== undefined && l.floor !== filters.floor) return false;
      if (filters.roomId && l.roomId !== filters.roomId) return false;
      if (filters.tenantId && l.tenantId !== filters.tenantId) return false;
      if (filters.leaseStatus && l.status !== filters.leaseStatus) return false;
      return true;
    });
  }, [
    filterOptions,
    filters.buildingId,
    filters.floor,
    filters.roomId,
    filters.tenantId,
    filters.leaseStatus,
  ]);

  const availableTenants = useMemo(() => {
    if (!filterOptions) return [];
    if (!filters.buildingId && filters.floor === undefined && !filters.roomId) {
      return filterOptions.tenants;
    }
    const tenantIds = new Set(availableLeases.map((l) => l.tenantId));
    if (tenantIds.size === 0) return filterOptions.tenants;
    return filterOptions.tenants.filter((tenant) => tenantIds.has(tenant.id));
  }, [availableLeases, filterOptions, filters.buildingId, filters.floor, filters.roomId]);

  const hasSubFilter = Boolean(
    fromMonth !== currentMonth ||
    toMonth !== currentMonth ||
    (filters.buildingId ?? '') !== (defaultBuildingId ?? '') ||
    filters.floor !== undefined ||
    filters.roomId ||
    filters.tenantId ||
    filters.leaseId ||
    filters.utilityName ||
    filters.leaseStatus,
  );

  const handleBuildingChange = (nextBuildingId: string) => {
    const val = nextBuildingId || undefined;
    onChange({
      ...filters,
      buildingId: val,
      floor: undefined,
      roomId: undefined,
      leaseId: undefined,
    });
  };

  const handleFloorChange = (rawFloor: string) => {
    const nextFloor = rawFloor === '' ? undefined : Number(rawFloor);
    const currentRoom = filterOptions?.rooms.find((r) => r.id === filters.roomId);
    const keepRoom =
      nextFloor === undefined || (currentRoom && currentRoom.floor === nextFloor)
        ? filters.roomId
        : undefined;
    const currentLease = filterOptions?.leases.find((l) => l.id === filters.leaseId);
    const keepLease =
      nextFloor === undefined || (currentLease && currentLease.floor === nextFloor)
        ? filters.leaseId
        : undefined;
    onChange({
      ...filters,
      floor: nextFloor,
      roomId: keepRoom,
      leaseId: keepLease,
    });
  };

  const handleRoomChange = (nextRoomId: string) => {
    const val = nextRoomId || undefined;
    const currentLease = filterOptions?.leases.find((l) => l.id === filters.leaseId);
    const keepLease =
      !val || (currentLease && currentLease.roomId === val) ? filters.leaseId : undefined;
    onChange({
      ...filters,
      roomId: val,
      leaseId: keepLease,
    });
  };

  const handleTenantChange = (nextTenantId: string) => {
    const val = nextTenantId || undefined;
    const currentLease = filterOptions?.leases.find((l) => l.id === filters.leaseId);
    const keepLease =
      !val || (currentLease && currentLease.tenantId === val) ? filters.leaseId : undefined;
    onChange({
      ...filters,
      tenantId: val,
      leaseId: keepLease,
    });
  };

  const handleReset = () => {
    onChange({
      fromMonth: currentMonth,
      toMonth: currentMonth,
      buildingId: defaultBuildingId || undefined,
    });
  };

  const presets: DatePresetKey[] = [
    'thisMonth',
    'last3Months',
    'last6Months',
    'ytd',
    'last24Months',
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.5}
          sx={{
            alignItems: { xs: 'stretch', md: 'center' },
            justifyContent: 'space-between',
            flexWrap: 'wrap',
          }}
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
                onClick={() => {
                  const range = getPresetRange(preset, currentMonth);
                  onChange({
                    ...filters,
                    month: undefined,
                    fromMonth: range.fromMonth,
                    toMonth: range.toMonth,
                  });
                }}
              />
            ))}
          </Stack>

          <Stack
            direction="row"
            spacing={1.5}
            useFlexGap
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          >
            <TextField
              size="small"
              type="month"
              label={t('filters.fromMonth')}
              value={fromMonth}
              onChange={(e) => {
                const nextFrom = e.target.value || currentMonth;
                onChange({
                  ...filters,
                  month: undefined,
                  fromMonth: nextFrom,
                  toMonth: toMonth < nextFrom ? nextFrom : toMonth,
                });
              }}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ minWidth: 150 }}
            />
            <TextField
              size="small"
              type="month"
              label={t('filters.toMonth')}
              value={toMonth}
              onChange={(e) => {
                const nextTo = e.target.value || currentMonth;
                onChange({
                  ...filters,
                  month: undefined,
                  fromMonth: fromMonth > nextTo ? nextTo : fromMonth,
                  toMonth: nextTo,
                });
              }}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ minWidth: 150 }}
            />
            <Button
              size="small"
              variant="text"
              startIcon={<RestartAltOutlinedIcon />}
              onClick={handleReset}
              disabled={!hasSubFilter}
            >
              {t('filters.reset')}
            </Button>
          </Stack>
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, 1fr)',
              md: 'repeat(4, 1fr)',
              xl: 'repeat(7, 1fr)',
            },
          }}
        >
          <TextField
            select
            size="small"
            label={t('filters.building')}
            value={filters.buildingId ?? ''}
            onChange={(e) => handleBuildingChange(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allBuildings')}</MenuItem>
            {(filterOptions?.buildings ?? []).map((b) => (
              <MenuItem key={b.id} value={b.id}>
                {b.code} — {b.name}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={t('filters.floor')}
            value={filters.floor !== undefined ? String(filters.floor) : ''}
            onChange={(e) => handleFloorChange(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allFloors')}</MenuItem>
            {availableFloors.map((floorNum) => (
              <MenuItem key={floorNum} value={String(floorNum)}>
                {formatFloorDisplayName(floorNum, lang)}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={t('filters.room')}
            value={filters.roomId ?? ''}
            onChange={(e) => handleRoomChange(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allRooms')}</MenuItem>
            {availableRooms.map((r) => (
              <MenuItem key={r.id} value={r.id}>
                #{r.roomNumber} · {formatFloorShortCode(r.floor)} (
                {t(`buildings:roomTypes.${r.roomType}` as never, { defaultValue: r.roomType })})
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={t('filters.tenant')}
            value={filters.tenantId ?? ''}
            onChange={(e) => handleTenantChange(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allTenants')}</MenuItem>
            {availableTenants.map((tenant) => (
              <MenuItem key={tenant.id} value={tenant.id}>
                {tenant.fullName}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={t('filters.lease')}
            value={filters.leaseId ?? ''}
            onChange={(e) => onChange({ ...filters, leaseId: e.target.value || undefined })}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allLeases')}</MenuItem>
            {availableLeases.map((l) => (
              <MenuItem key={l.id} value={l.id}>
                {l.leaseNumber} — #{l.roomNumber} ({l.tenantName})
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={t('filters.utility')}
            value={filters.utilityName ?? ''}
            onChange={(e) => onChange({ ...filters, utilityName: e.target.value || undefined })}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allUtilities')}</MenuItem>
            {(filterOptions?.utilityNames ?? []).map((name) => (
              <MenuItem key={name} value={name}>
                {name}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={t('filters.leaseStatus')}
            value={filters.leaseStatus ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                leaseStatus: (e.target.value || undefined) as LeaseStatus | undefined,
              })
            }
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">{t('filters.allStatuses')}</MenuItem>
            <MenuItem value="ACTIVE">{t('statuses.ACTIVE')}</MenuItem>
            <MenuItem value="ENDED">{t('statuses.ENDED')}</MenuItem>
            <MenuItem value="TERMINATED">{t('statuses.TERMINATED')}</MenuItem>
          </TextField>
        </Box>
      </Stack>
    </Paper>
  );
}
