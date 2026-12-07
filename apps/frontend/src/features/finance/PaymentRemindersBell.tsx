import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import {
  Badge,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  List,
  ListItem,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type {
  AppLanguage,
  PaymentEntryRecord,
  RentChargeRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import {
  invalidateFinanceGraph,
  invalidateLeasingGraph,
  queryKeys,
} from '../../services/query-keys.ts';
import { hasRole } from '../../services/users-audit.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { LeaseDetailsHost } from '../tenants/LeaseDetailsHost.tsx';
import { ChargeDetailsHost } from './ChargeDetailsHost.tsx';
import { RecordPaymentDialog } from './RecordPaymentDialog.tsx';
import {
  type PaymentDialogPreset,
  buildChargePaymentPreset,
  buildReminderPaymentPreset,
} from './payment-preset.ts';

function getUrgencyColor(urgency: UpcomingPaymentReminderRecord['urgency']) {
  if (urgency === 'DUE_TODAY') return 'error' as const;
  if (urgency === 'DUE_SOON') return 'warning' as const;
  return 'info' as const;
}

export function PaymentRemindersBell() {
  const { t, i18n } = useTranslation(['dashboard', 'finance', 'tenants', 'common']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formatMoney = useFormatMoney();
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const userRole = useAppStore((s) => s.currentUser?.role);
  const canManage = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [inspectChargeId, setInspectChargeId] = useState<string | null>(null);
  const [inspectLeaseId, setInspectLeaseId] = useState<string | null>(null);
  const [returnChargeId, setReturnChargeId] = useState<string | null>(null);
  const [confirmedPayment, setConfirmedPayment] = useState<PaymentEntryRecord | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentCharges, setPaymentCharges] = useState<RentChargeRecord[]>([]);
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(null);

  const remindersQuery = useQuery({
    queryKey: queryKeys.upcomingReminders(activeBuildingId, 10),
    queryFn: () => financeService.listUpcomingReminders(activeBuildingId || undefined, 10),
    refetchInterval: 60_000,
  });

  const reminders = remindersQuery.data ?? [];
  const count = reminders.length;
  const open = Boolean(anchorEl);

  const badgeColor: 'error' | 'warning' | 'info' = reminders.some((r) => r.urgency === 'DUE_TODAY')
    ? 'error'
    : reminders.some((r) => r.urgency === 'DUE_SOON')
      ? 'warning'
      : 'info';

  const refreshAll = useCallback(async () => {
    await Promise.all([invalidateFinanceGraph(queryClient), invalidateLeasingGraph(queryClient)]);
  }, [queryClient]);

  const openPaymentForCharge = useCallback((charge: RentChargeRecord) => {
    setConfirmedPayment(null);
    setPaymentCharges([charge]);
    setPaymentPreset(buildChargePaymentPreset(charge));
    setPaymentDialogOpen(true);
  }, []);

  const handleOpenDetails = (reminder: UpcomingPaymentReminderRecord) => {
    setAnchorEl(null);
    setInspectLeaseId(null);
    setReturnChargeId(null);
    setConfirmedPayment(null);
    setInspectChargeId(reminder.chargeId);
  };

  const handleCollectDirectly = async (reminder: UpcomingPaymentReminderRecord) => {
    setAnchorEl(null);
    setInspectChargeId(null);
    setInspectLeaseId(null);
    setReturnChargeId(null);
    setConfirmedPayment(null);
    try {
      const fullCharge = await financeService.getCharge(reminder.chargeId);
      openPaymentForCharge(fullCharge);
    } catch {
      setPaymentCharges([]);
      setPaymentPreset(buildReminderPaymentPreset(reminder));
      setPaymentDialogOpen(true);
    }
  };

  return (
    <>
      <Tooltip title={t('dashboard:overview.notifications.bellTooltip')}>
        <IconButton
          color="inherit"
          size="small"
          aria-label={t('dashboard:overview.notifications.bellTooltip')}
          onClick={(e) => setAnchorEl(e.currentTarget)}
        >
          <Badge badgeContent={count} color={badgeColor} max={99}>
            {count > 0 ? (
              <NotificationsActiveOutlinedIcon fontSize="small" color="action" />
            ) : (
              <NotificationsOutlinedIcon fontSize="small" />
            )}
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: { xs: 350, sm: 440 },
              maxHeight: 520,
              display: 'flex',
              flexDirection: 'column',
            },
          },
        }}
      >
        <Box sx={{ p: 2, pb: 1.5 }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {t('dashboard:overview.notifications.title')}
            </Typography>
            <Chip
              size="small"
              color={count > 0 ? badgeColor : 'default'}
              variant={count > 0 ? 'filled' : 'outlined'}
              label={count}
            />
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {t('dashboard:overview.notifications.subtitle')}
          </Typography>
        </Box>
        <Divider />

        {count === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <CalendarTodayOutlinedIcon color="disabled" sx={{ fontSize: 32, mb: 1 }} />
            <Typography variant="body2" color="text.secondary">
              {t('dashboard:overview.notifications.empty')}
            </Typography>
          </Box>
        ) : (
          <List dense disablePadding sx={{ overflowY: 'auto', flex: 1 }}>
            {reminders.map((r, index) => {
              const dualDate = formatDualCalendarDate(r.dueDate, dualLocale);
              const dateDisplay = dualDate.ec
                ? `${dualDate.gc} (${dualDate.ec})`
                : r.dueDate.slice(0, 10);
              const urgencyLabel =
                r.daysUntilDue <= 0
                  ? t('dashboard:overview.notifications.dueToday')
                  : r.daysUntilDue === 1
                    ? t('dashboard:overview.notifications.dueInOneDay')
                    : t('dashboard:overview.notifications.dueInDays', { days: r.daysUntilDue });
              return (
                <Box key={r.id}>
                  {index > 0 ? <Divider /> : null}
                  <ListItem
                    sx={{
                      display: 'block',
                      px: 2,
                      py: 1.5,
                      transition: 'background-color 120ms ease',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                          {r.tenantName}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block' }}
                          noWrap
                        >
                          {r.buildingName} ·{' '}
                          {t('finance:generate.roomLabel', { roomNumber: r.roomNumber })} ·{' '}
                          {r.leaseNumber}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        color={getUrgencyColor(r.urgency)}
                        variant="outlined"
                        label={urgencyLabel}
                        sx={{
                          flexShrink: 0,
                          height: 22,
                          '& .MuiChip-label': {
                            px: 1,
                            fontSize: '0.72rem',
                            fontWeight: 600,
                          },
                        }}
                      />
                    </Stack>

                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1 }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {formatMoney(r.outstandingCents)}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block' }}
                          noWrap
                        >
                          {dateDisplay} · {t('dashboard:overview.notifications.invoiceReady')}
                          {r.cycleMonths > 1
                            ? ` · ${t('dashboard:overview.notifications.cycleBadge', { months: r.cycleMonths })}`
                            : ''}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                          onClick={() => handleOpenDetails(r)}
                          sx={{
                            px: 1.25,
                            py: 0.4,
                            minWidth: 0,
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t('dashboard:overview.notifications.detailsAction')}
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          color="primary"
                          disableElevation
                          onClick={() => void handleCollectDirectly(r)}
                          sx={{
                            px: 1.5,
                            py: 0.4,
                            minWidth: 0,
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t('dashboard:overview.notifications.collectAction')}
                        </Button>
                      </Stack>
                    </Stack>
                  </ListItem>
                </Box>
              );
            })}
          </List>
        )}

        <Divider />
        <Box sx={{ p: 1.25, display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            size="small"
            endIcon={<ArrowForwardRoundedIcon />}
            onClick={() => {
              setAnchorEl(null);
              void navigate('/payments');
            }}
          >
            {t('dashboard:overview.notifications.openFinanceLink')}
          </Button>
        </Box>
      </Popover>

      <ChargeDetailsHost
        chargeId={inspectChargeId}
        canEdit={canManage}
        confirmedPayment={confirmedPayment}
        onClose={() => {
          setInspectChargeId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
        }}
        onChanged={refreshAll}
        onViewLease={(leaseId) => {
          setReturnChargeId(inspectChargeId);
          setInspectChargeId(null);
          setInspectLeaseId(leaseId);
        }}
        onPayCharge={(charge) => {
          openPaymentForCharge(charge);
        }}
      />

      <LeaseDetailsHost
        leaseId={inspectLeaseId}
        canManage={canManage}
        onClose={() => {
          setInspectLeaseId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
        }}
        onBack={
          returnChargeId
            ? () => {
                setInspectLeaseId(null);
                setInspectChargeId(returnChargeId);
                setReturnChargeId(null);
              }
            : undefined
        }
        backLabel={returnChargeId ? t('tenants:drawer.backToInvoice') : undefined}
        onChanged={refreshAll}
        onInspectCharge={(charge) => {
          setInspectLeaseId(null);
          setReturnChargeId(null);
          setConfirmedPayment(null);
          setInspectChargeId(charge.id);
        }}
        onPayCharge={(charge) => {
          openPaymentForCharge(charge);
        }}
      />

      <RecordPaymentDialog
        open={paymentDialogOpen}
        charges={paymentCharges}
        initialPreset={paymentPreset}
        onClose={() => {
          setPaymentDialogOpen(false);
          setPaymentPreset(null);
        }}
        onSaved={async (createdPayment) => {
          if (createdPayment?.chargeId) {
            setConfirmedPayment(createdPayment);
            setInspectLeaseId(null);
            setReturnChargeId(null);
            setInspectChargeId(createdPayment.chargeId);
          }
          await refreshAll();
        }}
      />
    </>
  );
}
