import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ApartmentIcon from '@mui/icons-material/Apartment';
import AssessmentIcon from '@mui/icons-material/Assessment';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import PeopleIcon from '@mui/icons-material/People';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import type { AppLanguage, PaymentEntryRecord, RentChargeRecord } from '@rent/shared-types';
import { formatDualCalendarDate, fromCents } from '@rent/shared-utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ErrorState, LoadingState, PageHeader, StatusChip } from '../components/index.ts';
import { RoomFormDialog } from '../features/buildings/RoomFormDialog.tsx';
import { DashboardKpiCard } from '../features/dashboard/DashboardKpiCard.tsx';
import { RevenueChartsSection } from '../features/dashboard/RevenueChartsSection.tsx';
import { RoomOccupancyMixCard } from '../features/dashboard/RoomOccupancyMixCard.tsx';
import { ChargeDetailsHost } from '../features/finance/ChargeDetailsHost.tsx';
import { PaymentDetailsHost } from '../features/finance/PaymentDetailsHost.tsx';
import { RecordPaymentDialog } from '../features/finance/RecordPaymentDialog.tsx';
import {
  type PaymentDialogPreset,
  buildChargePaymentPreset,
} from '../features/finance/payment-preset.ts';
import { LeaseDetailsHost } from '../features/tenants/LeaseDetailsHost.tsx';
import { useInspectionDrawerStack } from '../hooks/useDrawerStack.ts';
import { useFormatMoney } from '../hooks/useFormatMoney.ts';
import { buildingsService } from '../services/buildings.service.ts';
import {
  invalidateFinanceGraph,
  invalidateLeasingGraph,
  invalidatePropertyGraph,
  queryKeys,
} from '../services/query-keys.ts';
import { hasRole } from '../services/users-audit.service.ts';
import { useAppStore } from '../stores/app-store.ts';

export function OverviewDashboardPage() {
  const { t, i18n } = useTranslation(['dashboard', 'finance', 'tenants', 'common', 'nav']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formatMoney = useFormatMoney();
  const activeBuildingId = useAppStore((state) => state.activeBuildingId);
  const userRole = useAppStore((state) => state.currentUser?.role);
  const canManage = hasRole(userRole, ['ADMIN', 'ACCOUNTANT']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const [roomDialogOpen, setRoomDialogOpen] = useState(false);
  const drawerStack = useInspectionDrawerStack();
  const [confirmedPayment, setConfirmedPayment] = useState<PaymentEntryRecord | null>(null);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentCharges, setPaymentCharges] = useState<RentChargeRecord[]>([]);
  const [paymentPreset, setPaymentPreset] = useState<PaymentDialogPreset | null>(null);

  const refreshAll = useCallback(async () => {
    await Promise.all([invalidateFinanceGraph(queryClient), invalidateLeasingGraph(queryClient)]);
  }, [queryClient]);

  const openPaymentForCharge = useCallback((charge: RentChargeRecord) => {
    setConfirmedPayment(null);
    setPaymentCharges([charge]);
    setPaymentPreset(buildChargePaymentPreset(charge));
    setPaymentDialogOpen(true);
  }, []);

  const buildingsQuery = useQuery({
    queryKey: queryKeys.buildings,
    queryFn: () => buildingsService.listBuildings(),
  });

  const dashboardQuery = useQuery({
    queryKey: queryKeys.buildingDashboard(activeBuildingId),
    queryFn: () => buildingsService.getBuildingDashboard(activeBuildingId!),
    enabled: Boolean(activeBuildingId),
  });

  const sparklineLabels = useMemo(() => {
    const dates = dashboardQuery.data?.sparklineDates ?? [];
    const intlLocale =
      i18n.language === 'am' ? 'am-ET' : i18n.language === 'ti' ? 'ti-ER' : 'en-US';
    const formatter = new Intl.DateTimeFormat(intlLocale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return dates.map((isoDay) => {
      const dt = new Date(`${isoDay}T00:00:00Z`);
      return Number.isNaN(dt.getTime()) ? isoDay : formatter.format(dt);
    });
  }, [dashboardQuery.data?.sparklineDates, i18n.language]);

  if (!activeBuildingId || dashboardQuery.isLoading) {
    return <LoadingState message={t('dashboard:overview.loading')} />;
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <ErrorState
        title={t('dashboard:overview.loadError')}
        message={
          dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : t('dashboard:overview.loadError')
        }
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }

  const dashboard = dashboardQuery.data;
  const { building, finance } = dashboard;
  const buildings = buildingsQuery.data ?? [building];

  return (
    <Stack spacing={3}>
      <PageHeader
        title={`${building.name} — ${t('dashboard:overview.title')}`}
        subtitle={t('dashboard:overview.subtitle', { name: building.name })}
        actions={
          <>
            <Button
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={() => setRoomDialogOpen(true)}
            >
              {t('dashboard:overview.quickActions.addRoom')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<ApartmentIcon />}
              onClick={() => void navigate('/buildings')}
            >
              {t('dashboard:overview.quickActions.manageBuilding')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<PeopleIcon />}
              onClick={() => void navigate('/tenants')}
            >
              {t('dashboard:overview.quickActions.tenantsLeases')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<ReceiptLongIcon />}
              onClick={() => void navigate('/payments')}
            >
              {t('dashboard:overview.quickActions.paymentsLedger')}
            </Button>
            <Button
              variant="outlined"
              startIcon={<AssessmentIcon />}
              onClick={() => void navigate('/reports')}
            >
              {t('dashboard:overview.quickActions.reports')}
            </Button>
          </>
        }
      />

      {building.roomCount === 0 ? (
        <Alert
          severity="info"
          variant="outlined"
          action={
            <Button
              variant="contained"
              size="small"
              startIcon={<AddRoundedIcon />}
              onClick={() => setRoomDialogOpen(true)}
            >
              {t('dashboard:overview.addFirstRoom')}
            </Button>
          }
          sx={{ alignItems: 'center' }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('dashboard:overview.emptyRoomsTitle')}
          </Typography>
          <Typography variant="body2">
            {t('dashboard:overview.emptyRoomsDesc', { name: building.name })}
          </Typography>
        </Alert>
      ) : null}

      {dashboard.upcomingPaymentReminders.length > 0 ? (
        <Alert
          severity={
            dashboard.upcomingPaymentReminders.some((r) => r.urgency === 'DUE_TODAY')
              ? 'warning'
              : 'info'
          }
          variant="outlined"
          icon={<NotificationsActiveOutlinedIcon />}
          action={
            <Button
              size="small"
              color={
                dashboard.upcomingPaymentReminders.some((r) => r.urgency === 'DUE_TODAY')
                  ? 'warning'
                  : 'info'
              }
              variant="contained"
              onClick={() => void navigate('/payments')}
            >
              {t('dashboard:overview.sections.viewAllUpcoming')}
            </Button>
          }
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('dashboard:overview.sections.upcomingPaymentsTitle', {
              count: dashboard.upcomingPaymentReminders.length,
            })}
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {t('dashboard:overview.sections.upcomingPaymentsDesc')}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
            {dashboard.upcomingPaymentReminders.slice(0, 4).map((r) => {
              const dual = formatDualCalendarDate(r.dueDate, dualLocale);
              const dueLabel = dual.ec ? dual.ec : r.dueDate.slice(0, 10);
              const dayText =
                r.daysUntilDue <= 0
                  ? t('dashboard:overview.notifications.dueToday')
                  : r.daysUntilDue === 1
                    ? t('dashboard:overview.notifications.dueInOneDay')
                    : t('dashboard:overview.notifications.dueInDays', { days: r.daysUntilDue });
              return (
                <Chip
                  key={r.id}
                  size="small"
                  clickable
                  color={
                    r.urgency === 'DUE_TODAY'
                      ? 'error'
                      : r.urgency === 'DUE_SOON'
                        ? 'warning'
                        : 'info'
                  }
                  variant="outlined"
                  label={`${r.tenantName} (${r.roomNumber}) · ${dayText} (${dueLabel}) · ${formatMoney(r.outstandingCents)}`}
                  onClick={() => {
                    setConfirmedPayment(null);
                    drawerStack.openRoot('charge', r.chargeId);
                  }}
                />
              );
            })}
          </Stack>
        </Alert>
      ) : null}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <DashboardKpiCard
            title={t('dashboard:overview.kpis.occupancyRate')}
            value={`${dashboard.occupancyRatePercent.toFixed(1)}%`}
            subtitle={t('dashboard:overview.kpis.occupancyDetail', {
              occupied: building.occupiedRoomCount,
              total: building.roomCount,
            })}
            badgeText={t('dashboard:overview.kpis.tenantsAndLeasesDetail', {
              tenants: dashboard.tenantCount,
              leases: dashboard.activeLeaseCount,
            })}
            badgeColor="primary"
            trendColor="primary"
            sparklineData={dashboard.dailyOccupancySparkline}
            sparklineLabels={sparklineLabels}
            valueFormatter={(v) => (v === null ? '' : `${v}%`)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <DashboardKpiCard
            title={t('dashboard:overview.kpis.totalCollected')}
            value={formatMoney(finance.totalCollectedCents)}
            subtitle={t('dashboard:overview.kpis.billedSummary', {
              amount: formatMoney(finance.totalBilledCents),
            })}
            badgeColor="success"
            trendColor="success"
            sparklineData={dashboard.dailyCollectedSparkline.map(fromCents)}
            sparklineLabels={sparklineLabels}
            valueFormatter={(v) => (v === null ? '' : formatMoney(Math.round(v * 100)))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <DashboardKpiCard
            title={t('dashboard:overview.kpis.outstandingBalance')}
            value={formatMoney(finance.totalOutstandingCents)}
            subtitle={t('dashboard:overview.kpis.openChargesDetail', {
              count: finance.openChargeCount,
            })}
            badgeText={
              dashboard.overdueLeaseCount > 0
                ? t('dashboard:overview.kpis.overdueLeases', {
                    count: dashboard.overdueLeaseCount,
                  })
                : undefined
            }
            badgeColor={dashboard.overdueLeaseCount > 0 ? 'error' : 'default'}
            trendColor={dashboard.overdueLeaseCount > 0 ? 'error' : 'warning'}
            sparklineData={dashboard.dailyBilledSparkline.map(fromCents)}
            sparklineLabels={sparklineLabels}
            valueFormatter={(v) => (v === null ? '' : formatMoney(Math.round(v * 100)))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <DashboardKpiCard
            title={t('dashboard:overview.kpis.netOperating')}
            value={formatMoney(finance.netOperatingCents)}
            subtitle={t('dashboard:overview.kpis.expensesDetail', {
              amount: formatMoney(finance.totalExpensesCents),
            })}
            badgeColor={finance.netOperatingCents >= 0 ? 'success' : 'error'}
            trendColor={finance.netOperatingCents >= 0 ? 'success' : 'error'}
            sparklineData={dashboard.dailyExpenseSparkline.map(fromCents)}
            sparklineLabels={sparklineLabels}
            valueFormatter={(v) => (v === null ? '' : formatMoney(Math.round(v * 100)))}
          />
        </Grid>
      </Grid>

      <RevenueChartsSection monthlyTrend={dashboard.monthlyTrend} />

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <RoomOccupancyMixCard breakdown={dashboard.roomStatusBreakdown} />
        </Grid>

        <Grid size={{ xs: 12, md: 6, lg: 4 }}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Stack
                direction="row"
                sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}
              >
                <Typography component="h2" variant="h3">
                  {t('dashboard:overview.sections.overdueTitle', {
                    count: dashboard.overdueBalances.length,
                  })}
                </Typography>
              </Stack>
              {dashboard.overdueBalances.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t('dashboard:overview.sections.noOverdue')}
                </Typography>
              ) : (
                <List dense disablePadding>
                  {dashboard.overdueBalances.slice(0, 6).map((row, index) => (
                    <Box key={row.leaseId}>
                      {index > 0 ? <Divider /> : null}
                      <ListItem disableGutters sx={{ py: 1 }}>
                        <ListItemText
                          primary={`${row.tenantName} • ${row.roomNumber}`}
                          secondary={t('dashboard:overview.sections.overduePeriods', {
                            count: row.overdueChargeCount,
                            date: row.earliestDueDate.slice(0, 10),
                          })}
                          slotProps={{
                            primary: { variant: 'body2', sx: { fontWeight: 600 } },
                            secondary: { variant: 'caption' },
                          }}
                        />
                        <Chip
                          size="small"
                          color="error"
                          variant="outlined"
                          label={formatMoney(row.overdueAmountCents)}
                        />
                      </ListItem>
                    </Box>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6, lg: 4 }}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Typography component="h2" variant="h3" sx={{ mb: 1.5 }}>
                {t('dashboard:overview.sections.recentPaymentsTitle')}
              </Typography>
              {dashboard.recentPayments.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t('dashboard:overview.sections.noRecentPayments')}
                </Typography>
              ) : (
                <List dense disablePadding>
                  {dashboard.recentPayments.slice(0, 6).map((entry, index) => (
                    <Box key={entry.id}>
                      {index > 0 ? <Divider /> : null}
                      <ListItemButton
                        onClick={() => {
                          setConfirmedPayment(null);
                          drawerStack.openRoot('payment', entry.id);
                        }}
                        sx={{ px: 0.75, py: 1, borderRadius: 1, gap: 1 }}
                      >
                        <ListItemText
                          primary={`${entry.tenantName} (${entry.roomNumber})`}
                          secondary={`${entry.entryNumber} • ${entry.paidAt.slice(0, 10)}`}
                          slotProps={{
                            primary: { variant: 'body2', noWrap: true, sx: { fontWeight: 600 } },
                            secondary: { variant: 'caption', noWrap: true },
                          }}
                        />
                        <Stack
                          direction="row"
                          spacing={0.75}
                          sx={{ alignItems: 'center', flexShrink: 0 }}
                        >
                          <StatusChip status={entry.entryType} />
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {formatMoney(entry.amountCents)}
                          </Typography>
                        </Stack>
                      </ListItemButton>
                    </Box>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <RoomFormDialog
        open={roomDialogOpen}
        editingRoom={null}
        buildings={buildings}
        defaultBuildingId={activeBuildingId}
        onClose={() => setRoomDialogOpen(false)}
        onSaved={async () => {
          await invalidatePropertyGraph(queryClient);
        }}
      />

      <ChargeDetailsHost
        chargeId={drawerStack.activeChargeId}
        canEdit={canManage}
        canReverse={canManage}
        confirmedPayment={confirmedPayment}
        onClose={() => {
          setConfirmedPayment(null);
          drawerStack.closeAll();
        }}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshAll}
        onViewLease={(leaseId) => drawerStack.pushTarget('lease', leaseId)}
        onInspectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
        onPayCharge={(charge) => {
          openPaymentForCharge(charge);
        }}
      />

      <PaymentDetailsHost
        paymentId={drawerStack.activePaymentId}
        canReverse={canManage}
        onClose={() => {
          setConfirmedPayment(null);
          drawerStack.closeAll();
        }}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshAll}
        onViewInvoice={(chargeId) => drawerStack.pushTarget('charge', chargeId)}
        onViewLease={(leaseId) => drawerStack.pushTarget('lease', leaseId)}
        onSelectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
      />

      <LeaseDetailsHost
        leaseId={drawerStack.activeLeaseId}
        canManage={canManage}
        onClose={() => {
          setConfirmedPayment(null);
          drawerStack.closeAll();
        }}
        onBack={drawerStack.goBack}
        backLabel={drawerStack.backLabel}
        onChanged={refreshAll}
        onInspectCharge={(charge) => {
          setConfirmedPayment(null);
          drawerStack.pushTarget('charge', charge.id);
        }}
        onInspectPayment={(paymentId) => drawerStack.pushTarget('payment', paymentId)}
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
            drawerStack.openRoot('charge', createdPayment.chargeId);
          }
          await refreshAll();
        }}
      />
    </Stack>
  );
}
