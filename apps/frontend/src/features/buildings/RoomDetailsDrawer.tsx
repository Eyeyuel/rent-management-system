import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import SquareFootOutlinedIcon from '@mui/icons-material/SquareFootOutlined';
import { Box, Button, Chip, Divider, Grid, Paper, Stack, Typography } from '@mui/material';
import type { RoomRecord } from '@rent/shared-types';
import { formatFloorDisplayName } from '@rent/shared-utils';
import { useTranslation } from 'react-i18next';
import { AppDrawer, StatusChip } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';

interface RoomDetailsDrawerProps {
  room: RoomRecord | null;
  canManage: boolean;
  onClose: () => void;
  onEditRoom: (room: RoomRecord) => void;
}

export function RoomDetailsDrawer({
  room,
  canManage,
  onClose,
  onEditRoom,
}: RoomDetailsDrawerProps) {
  const { t, i18n } = useTranslation(['buildings', 'common']);
  const formatMoney = useFormatMoney();

  if (!room) {
    return (
      <AppDrawer open={false} title="" onClose={onClose}>
        {null}
      </AppDrawer>
    );
  }

  const localeCode = i18n.language === 'am' ? 'am' : i18n.language === 'ti' ? 'ti' : 'en';
  const locale = localeCode === 'am' ? 'am-ET' : localeCode === 'ti' ? 'ti-ER' : 'en-US';
  const sizeFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const formattedSize =
    room.sizeSqm !== null
      ? t('buildings:roomSizeValue', { size: sizeFormatter.format(room.sizeSqm) })
      : t('common:labels.notAvailable');

  const ratePerSqm =
    room.sizeSqm !== null && room.sizeSqm > 0
      ? t('buildings:drawer.ratePerSqm', {
          rate: formatMoney(Math.round(room.monthlyRateCents / room.sizeSqm)),
        })
      : null;

  return (
    <AppDrawer
      open={Boolean(room)}
      width={460}
      title={t('buildings:drawer.title', { roomNumber: room.roomNumber })}
      onClose={onClose}
    >
      <Stack spacing={2.5}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {room.buildingCode} — {room.buildingName}
            </Typography>
            <Stack
              direction="row"
              spacing={1}
              sx={{ mt: 1, flexWrap: 'wrap', alignItems: 'center' }}
              useFlexGap
            >
              <StatusChip status={room.status} />
              <Chip
                size="small"
                variant="outlined"
                icon={<SquareFootOutlinedIcon fontSize="small" />}
                label={formattedSize}
              />
            </Stack>
          </Box>
          {canManage ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={() => onEditRoom(room)}
              sx={{ flexShrink: 0 }}
            >
              {t('buildings:editRoom')}
            </Button>
          ) : null}
        </Stack>

        <Grid container spacing={1.5}>
          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('buildings:columns.monthlyRate')}
              </Typography>
              <Typography
                variant="subtitle1"
                sx={{ fontWeight: 700, mt: 0.25, fontVariantNumeric: 'tabular-nums' }}
              >
                {formatMoney(room.monthlyRateCents)}
              </Typography>
              {ratePerSqm ? (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {ratePerSqm}
                </Typography>
              ) : null}
            </Paper>
          </Grid>

          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('buildings:columns.size')}
              </Typography>
              <Typography
                variant="subtitle1"
                sx={{ fontWeight: 700, mt: 0.25, fontVariantNumeric: 'tabular-nums' }}
              >
                {formattedSize}
              </Typography>
            </Paper>
          </Grid>

          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('buildings:columns.floor')}
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mt: 0.25 }}>
                {formatFloorDisplayName(room.floor, localeCode)}
              </Typography>
            </Paper>
          </Grid>

          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('buildings:columns.type')}
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mt: 0.25 }}>
                {t(`buildings:roomTypes.${room.roomType}` as never, {
                  defaultValue: room.roomType,
                })}
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <Paper variant="outlined" sx={{ p: 1.75 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <PersonOutlineRoundedIcon fontSize="small" color="action" />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('buildings:columns.currentTenant')}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {room.activeTenantName
                  ? room.activeTenantName
                  : room.status === 'MAINTENANCE'
                    ? t('buildings:drawer.maintenanceNotice')
                    : t('buildings:drawer.vacantReady')}
              </Typography>
            </Box>
          </Stack>
        </Paper>

        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
            {t('buildings:drawer.descriptionTitle')}
          </Typography>
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              bgcolor: 'action.hover',
              minHeight: 88,
            }}
          >
            <Typography
              variant="body2"
              color={room.notes ? 'text.primary' : 'text.secondary'}
              sx={{
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                fontStyle: room.notes ? 'normal' : 'italic',
              }}
            >
              {room.notes ?? t('buildings:drawer.noDescription')}
            </Typography>
          </Paper>
        </Box>

        <Divider />

        <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
          <Typography variant="caption" color="text.secondary">
            {t('buildings:drawer.createdAt', {
              date: dateFormatter.format(new Date(room.createdAt)),
            })}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {t('buildings:drawer.updatedAt', {
              date: dateFormatter.format(new Date(room.updatedAt)),
            })}
          </Typography>
        </Stack>
      </Stack>
    </AppDrawer>
  );
}
