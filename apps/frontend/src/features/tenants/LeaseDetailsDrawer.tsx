import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import { Box, Button, Chip, Divider, Grid, Paper, Stack, Typography } from '@mui/material';
import type { LeaseRecord } from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import { useTranslation } from 'react-i18next';
import { AppDrawer, StatusChip } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useAppStore } from '../../stores/app-store.ts';

interface LeaseDetailsDrawerProps {
  lease: LeaseRecord | null;
  canManage: boolean;
  onClose: () => void;
  onRenew: (lease: LeaseRecord) => void;
  onEditBilling: (lease: LeaseRecord) => void;
  onExportWord: (lease: LeaseRecord) => void;
}

export function LeaseDetailsDrawer({
  lease,
  canManage,
  onClose,
  onRenew,
  onEditBilling,
  onExportWord,
}: LeaseDetailsDrawerProps) {
  const { t } = useTranslation(['tenants', 'buildings', 'common']);
  const language = useAppStore((s) => s.language);
  const formatMoney = useFormatMoney();

  if (!lease) {
    return (
      <AppDrawer open={false} title="" onClose={onClose}>
        {null}
      </AppDrawer>
    );
  }

  const formatDualInline = (iso: string): string => {
    const dual = formatDualCalendarDate(iso, language);
    return dual.ec ? `${dual.gc} (${dual.ec} EC)` : iso.slice(0, 10);
  };

  const formatSignedMoney = (cents: number): string => {
    if (cents === 0) return t('tenants:drawer.unchangedRent');
    return `${cents > 0 ? '+' : '-'}${formatMoney(Math.abs(cents))}`;
  };

  const enabledUtilities = lease.utilities.filter((u) => u.isEnabled);

  return (
    <AppDrawer
      open={Boolean(lease)}
      width={520}
      title={t('tenants:drawer.title', { leaseNumber: lease.leaseNumber })}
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
              {lease.tenantName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {lease.buildingName} · {t('tenants:columns.room')} {lease.roomNumber} ·{' '}
              {lease.tenantPhone}
            </Typography>
          </Box>
          <StatusChip status={lease.status} />
        </Stack>

        <Grid container spacing={1.5}>
          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('tenants:drawer.initialRent')}
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 0.25 }}>
                {formatMoney(lease.initialMonthlyRentCents)}
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('tenants:drawer.currentRent')}
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 0.25 }}>
                {formatMoney(lease.monthlyRentCents)}
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('tenants:drawer.totalBilledAndPaid')}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }}>
                {formatMoney(lease.totalChargedCents)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t('tenants:drawer.paidAmount', { amount: formatMoney(lease.totalPaidCents) })}
              </Typography>
            </Paper>
          </Grid>
          <Grid size={{ xs: 6 }}>
            <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
              <Typography variant="caption" color="text.secondary">
                {t('tenants:columns.balance')}
              </Typography>
              <Typography
                variant="subtitle1"
                color={lease.balanceCents > 0 ? 'warning.main' : 'success.main'}
                sx={{ fontWeight: 700, mt: 0.25 }}
              >
                {formatMoney(lease.balanceCents)}
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <Divider />

        <Stack spacing={1.25}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              {t('tenants:drawer.timelineTitle')}
            </Typography>
            <Chip
              size="small"
              variant="outlined"
              label={t('tenants:columns.renewalsCount', { count: lease.renewals.length })}
            />
          </Stack>

          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                {t('tenants:drawer.originalTerm')}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {formatMoney(lease.initialMonthlyRentCents)}
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {formatDualInline(lease.startDate)} → {formatDualInline(lease.initialEndDate)}
            </Typography>
          </Paper>

          {lease.renewals.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t('tenants:drawer.noRenewals')}
            </Typography>
          ) : (
            lease.renewals.map((renewal, idx) => (
              <Paper key={renewal.id} variant="outlined" sx={{ p: 1.5 }}>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
                  useFlexGap
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    {t('tenants:drawer.renewalIndex', { index: idx + 1 })} ·{' '}
                    {formatDualInline(renewal.renewedAt)}
                  </Typography>
                  <Chip
                    size="small"
                    color={
                      renewal.rentChangeCents > 0
                        ? 'info'
                        : renewal.rentChangeCents < 0
                          ? 'warning'
                          : 'default'
                    }
                    variant="outlined"
                    label={formatSignedMoney(renewal.rentChangeCents)}
                  />
                </Stack>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  {formatMoney(renewal.previousMonthlyRentCents)} →{' '}
                  {formatMoney(renewal.newMonthlyRentCents)}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mt: 0.25 }}
                >
                  {t('tenants:drawer.extendedEndRange', {
                    from: formatDualInline(renewal.previousEndDate),
                    to: formatDualInline(renewal.newEndDate),
                  })}
                </Typography>
                {renewal.notes ? (
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                    {renewal.notes}
                  </Typography>
                ) : null}
                {renewal.performedByName ? (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 0.25 }}
                  >
                    {t('tenants:drawer.recordedBy', { name: renewal.performedByName })}
                  </Typography>
                ) : null}
              </Paper>
            ))
          )}
        </Stack>

        <Divider />

        <Stack spacing={1}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('tenants:drawer.billingAndUtilities')}
          </Typography>
          <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
            <Chip
              size="small"
              variant="outlined"
              label={
                lease.vatEnabled ? t('tenants:columns.taxBadge') : t('tenants:drawer.vatExempt')
              }
            />
            {lease.withholdingRateBps > 0 ? (
              <Chip
                size="small"
                variant="outlined"
                label={t('tenants:columns.withholdingBadge', {
                  rate: lease.withholdingRateBps / 100,
                })}
              />
            ) : null}
            <Chip
              size="small"
              variant="outlined"
              label={t('tenants:drawer.billingDayBadge', { day: lease.billingDay })}
            />
            {lease.depositCents > 0 ? (
              <Chip
                size="small"
                variant="outlined"
                label={t('tenants:drawer.depositBadge', {
                  amount: formatMoney(lease.depositCents),
                })}
              />
            ) : null}
          </Stack>
          {enabledUtilities.length > 0 ? (
            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', pt: 0.5 }} useFlexGap>
              {enabledUtilities.map((u) => (
                <Chip
                  key={u.id}
                  size="small"
                  color="info"
                  variant="outlined"
                  label={`${u.name} (${t(`buildings:utilities.modes.${u.billingMode}`)})`}
                />
              ))}
            </Stack>
          ) : null}
        </Stack>

        <Divider />

        <Stack
          direction="row"
          spacing={1}
          sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}
          useFlexGap
        >
          <Button
            size="small"
            variant="outlined"
            startIcon={<DescriptionOutlinedIcon />}
            onClick={() => onExportWord(lease)}
          >
            {t('tenants:tooltips.exportWordAgreement')}
          </Button>
          {lease.status === 'ACTIVE' ? (
            <>
              {canManage ? (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<TuneOutlinedIcon />}
                  onClick={() => onEditBilling(lease)}
                >
                  {t('tenants:tooltips.billingSettings')}
                </Button>
              ) : null}
              <Button
                size="small"
                variant="contained"
                startIcon={<EventRepeatIcon />}
                onClick={() => onRenew(lease)}
              >
                {t('tenants:tooltips.renewLease')}
              </Button>
            </>
          ) : null}
        </Stack>
      </Stack>
    </AppDrawer>
  );
}
