import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import SavingsOutlinedIcon from '@mui/icons-material/SavingsOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import type { AppLanguage, LeaseRecord, RentChargeRecord } from '@rent/shared-types';
import { formatDisplayDate, formatDualCalendarDate } from '@rent/shared-utils';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDrawer, StatusChip } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { BankIcon } from '../finance/BankIcon.tsx';

interface LeaseDetailsDrawerProps {
  open?: boolean;
  lease: LeaseRecord | null;
  loading?: boolean;
  errorMessage?: string | null;
  canManage: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onRetry?: () => void;
  onRenew: (lease: LeaseRecord) => void;
  onEditBilling: (lease: LeaseRecord) => void;
  onManageLitigation?: (lease: LeaseRecord) => void;
  onRecordDeposit?: (lease: LeaseRecord) => void;
  onExportWord: (lease: LeaseRecord) => void;
  onInspectCharge?: (charge: RentChargeRecord) => void;
  onInspectPayment?: (paymentId: string) => void;
  onPayCharge?: (charge: RentChargeRecord) => void;
}

export function LeaseDetailsDrawer({
  open,
  lease,
  loading = false,
  errorMessage = null,
  canManage,
  onClose,
  onBack,
  backLabel,
  onRetry,
  onRenew,
  onEditBilling,
  onManageLitigation,
  onRecordDeposit,
  onExportWord,
  onInspectCharge,
  onInspectPayment,
  onPayCharge,
}: LeaseDetailsDrawerProps) {
  const { t, i18n } = useTranslation(['tenants', 'buildings', 'finance', 'common']);
  const language = useAppStore((s) => s.language);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const [{ startOfTodayMs, endOfTodayMs }] = useState(() => {
    const now = new Date();
    return {
      startOfTodayMs: Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
      endOfTodayMs: Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        23,
        59,
        59,
        999,
      ),
    };
  });

  const chargesQuery = useQuery({
    queryKey: [...queryKeys.financeCharges(lease?.buildingId), 'lease', lease?.id ?? ''],
    queryFn: () => financeService.listCharges({ leaseId: lease!.id, page: 1, pageSize: 100 }),
    enabled: Boolean(lease?.id),
  });

  const paymentsQuery = useQuery({
    queryKey: [...queryKeys.financePayments(lease?.buildingId), 'lease', lease?.id ?? ''],
    queryFn: () => financeService.listPayments({ leaseId: lease!.id, page: 1, pageSize: 50 }),
    enabled: Boolean(lease?.id),
  });

  const isOpen = open ?? Boolean(lease);

  if (!isOpen) {
    return (
      <AppDrawer open={false} title="" onClose={onClose}>
        {null}
      </AppDrawer>
    );
  }

  if (!lease) {
    return (
      <AppDrawer
        open
        width={520}
        title={errorMessage ? t('tenants:drawer.loadError') : t('tenants:drawer.loadingTitle')}
        onClose={onClose}
        onBack={onBack}
        backLabel={backLabel}
      >
        {loading ? (
          <Stack spacing={2}>
            <Skeleton variant="rounded" height={64} />
            <Skeleton variant="rounded" height={120} />
            <Skeleton variant="rounded" height={160} />
          </Stack>
        ) : (
          <Alert
            severity="error"
            action={
              onRetry ? (
                <Button color="inherit" size="small" onClick={onRetry}>
                  {t('common:actions.retry')}
                </Button>
              ) : undefined
            }
          >
            {errorMessage || t('tenants:drawer.loadError')}
          </Alert>
        )}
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
      onBack={onBack}
      backLabel={backLabel}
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
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
            {lease.isUnderLitigation ? (
              <Chip
                size="small"
                color="error"
                variant="outlined"
                label={t('tenants:drawer.underLitigationBadge')}
              />
            ) : null}
            <StatusChip status={lease.status} />
          </Stack>
        </Stack>

        {lease.isUnderLitigation ? (
          <Alert
            severity="error"
            variant="outlined"
            action={
              canManage && onManageLitigation ? (
                <Button color="inherit" size="small" onClick={() => onManageLitigation(lease)}>
                  {t('tenants:drawer.manageLitigationShort')}
                </Button>
              ) : undefined
            }
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              {t('tenants:drawer.underLitigationBadge')}
              {lease.litigationSince
                ? ` — ${t('tenants:drawer.litigationSinceLabel', {
                    date: formatDualInline(lease.litigationSince),
                  })}`
                : ''}
            </Typography>
            {lease.litigationNotes ? (
              <Typography variant="body2" sx={{ mt: 0.25 }}>
                {lease.litigationNotes}
              </Typography>
            ) : null}
          </Alert>
        ) : null}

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
              color="primary"
              label={t('tenants:drawer.paymentCycleBadge', {
                months: lease.paymentFrequencyMonths,
              })}
            />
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
            {(lease.depositsCollectedCents ?? 0) > 0 ? (
              <Chip
                size="small"
                color="secondary"
                variant="outlined"
                label={t('tenants:drawer.depositReceivedBadge', {
                  amount: formatMoney(lease.depositsCollectedCents!),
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

        <Stack spacing={1}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('tenants:drawer.invoiceScheduleTitle', {
              count: chargesQuery.data?.items.length ?? 0,
            })}
          </Typography>
          {chargesQuery.isLoading ? (
            <Skeleton variant="rounded" height={84} />
          ) : (chargesQuery.data?.items.length ?? 0) === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t('tenants:drawer.noInvoicesYet')}
            </Typography>
          ) : (
            <Stack spacing={0.75} sx={{ maxHeight: 260, overflowY: 'auto', pr: 0.5 }}>
              {(chargesQuery.data?.items ?? []).map((ch) => {
                const dueMs = new Date(ch.dueDate).getTime();
                const dueDual = formatDualCalendarDate(ch.dueDate, dualLocale);
                const coverageText =
                  ch.periodStartDate && ch.periodEndDate
                    ? `${ch.periodStartDate.slice(0, 10)} → ${ch.periodEndDate.slice(0, 10)}`
                    : ch.periodMonth;
                return (
                  <Paper
                    key={ch.id}
                    variant="outlined"
                    tabIndex={onInspectCharge ? 0 : undefined}
                    aria-label={onInspectCharge ? t('finance:tooltips.viewInvoice') : undefined}
                    onClick={onInspectCharge ? () => onInspectCharge(ch) : undefined}
                    onKeyDown={
                      onInspectCharge
                        ? (event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onInspectCharge(ch);
                            }
                          }
                        : undefined
                    }
                    sx={{
                      p: 1.25,
                      cursor: onInspectCharge ? 'pointer' : 'default',
                      '&:hover': onInspectCharge ? { bgcolor: 'action.hover' } : undefined,
                      '&:focus-visible': onInspectCharge
                        ? {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: -2,
                          }
                        : undefined,
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                          {coverageText}
                          {ch.cycleMonths > 1
                            ? ` (${t('tenants:form.cycleMonthsChip', { months: ch.cycleMonths })})`
                            : ''}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {dueDual.ec ? `${dueDual.gc} (${dueDual.ec})` : ch.dueDate.slice(0, 10)}
                        </Typography>
                      </Box>
                      <Stack spacing={0.5} sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {formatMoney(ch.amountCents)}
                        </Typography>
                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                          <StatusChip status={ch.status} />
                          {ch.status === 'OPEN' && dueMs < startOfTodayMs ? (
                            <Chip
                              size="small"
                              color="error"
                              variant="outlined"
                              label={t('tenants:drawer.overdueTag')}
                            />
                          ) : ch.status === 'OPEN' && dueMs <= endOfTodayMs ? (
                            <Chip
                              size="small"
                              color="warning"
                              variant="outlined"
                              label={t('tenants:drawer.dueTodayTag')}
                            />
                          ) : ch.status === 'OPEN' && dueMs > endOfTodayMs ? (
                            <Chip
                              size="small"
                              variant="outlined"
                              label={t('tenants:drawer.scheduledTag')}
                            />
                          ) : null}
                          {onPayCharge && ch.status === 'OPEN' && ch.outstandingCents > 0 ? (
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={(event) => {
                                event.stopPropagation();
                                onPayCharge(ch);
                              }}
                            >
                              {t('common:actions.pay')}
                            </Button>
                          ) : null}
                        </Stack>
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Stack>

        <Divider />

        <Stack spacing={1}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('tenants:drawer.paymentHistoryTitle', {
              count: paymentsQuery.data?.items.length ?? 0,
            })}
          </Typography>
          {paymentsQuery.isLoading ? (
            <Skeleton variant="rounded" height={84} />
          ) : (paymentsQuery.data?.items.length ?? 0) === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t('tenants:drawer.noPaymentsYet')}
            </Typography>
          ) : (
            <Stack spacing={0.75} sx={{ maxHeight: 240, overflowY: 'auto', pr: 0.5 }}>
              {(paymentsQuery.data?.items ?? []).map((entry) => {
                const paidDual = formatDualCalendarDate(entry.paidAt, dualLocale);
                const paidText = paidDual.ec
                  ? `${paidDual.gc} (${paidDual.ec})`
                  : formatDisplayDate(entry.paidAt);
                const isReversal = entry.entryType === 'REVERSAL' || entry.amountCents < 0;
                const refOrCheque = entry.chequeNumber || entry.referenceNumber;
                return (
                  <Paper
                    key={entry.id}
                    variant="outlined"
                    tabIndex={onInspectPayment ? 0 : undefined}
                    aria-label={
                      onInspectPayment ? t('finance:tooltips.viewPaymentDetails') : undefined
                    }
                    onClick={onInspectPayment ? () => onInspectPayment(entry.id) : undefined}
                    onKeyDown={
                      onInspectPayment
                        ? (event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onInspectPayment(entry.id);
                            }
                          }
                        : undefined
                    }
                    sx={{
                      p: 1.25,
                      cursor: onInspectPayment ? 'pointer' : 'default',
                      '&:hover': onInspectPayment ? { bgcolor: 'action.hover' } : undefined,
                      '&:focus-visible': onInspectPayment
                        ? {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: -2,
                          }
                        : undefined,
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Stack
                          direction="row"
                          spacing={0.75}
                          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                        >
                          <Typography
                            variant="body2"
                            className="tabular-nums"
                            sx={{ fontWeight: 600 }}
                          >
                            {entry.entryNumber}
                          </Typography>
                          <StatusChip status={entry.entryType} />
                          {entry.isReversed ? (
                            <Chip
                              size="small"
                              color="warning"
                              variant="outlined"
                              label={t('finance:ledger.reversedBadge')}
                            />
                          ) : null}
                        </Stack>
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{ alignItems: 'center', mt: 0.25, flexWrap: 'wrap' }}
                        >
                          {entry.bankName ? <BankIcon bankName={entry.bankName} size={14} /> : null}
                          <Typography variant="caption" color="text.secondary" noWrap>
                            {[
                              t(`common:status.${entry.paymentMethod}`, {
                                defaultValue: entry.paymentMethod,
                              }),
                              entry.bankName,
                              refOrCheque ? `#${refOrCheque}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </Typography>
                        </Stack>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block' }}
                        >
                          {paidText}
                          {entry.chargePeriodMonth ? ` · ${entry.chargePeriodMonth}` : ''}
                        </Typography>
                      </Box>
                      <Typography
                        variant="body2"
                        className="tabular-nums"
                        sx={{
                          fontWeight: 700,
                          color: entry.isReversed
                            ? 'text.secondary'
                            : isReversal
                              ? 'error.main'
                              : 'success.main',
                          textDecoration: entry.isReversed ? 'line-through' : 'none',
                          flexShrink: 0,
                        }}
                      >
                        {formatMoney(entry.amountCents)}
                      </Typography>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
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
          {canManage && onRecordDeposit ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<SavingsOutlinedIcon />}
              onClick={() => onRecordDeposit(lease)}
            >
              {t('tenants:drawer.recordDepositAction')}
            </Button>
          ) : null}
          {canManage && onManageLitigation ? (
            <Button
              size="small"
              variant="outlined"
              color={lease.isUnderLitigation ? 'error' : 'warning'}
              startIcon={<GavelOutlinedIcon />}
              onClick={() => onManageLitigation(lease)}
            >
              {t('tenants:drawer.litigationAction')}
            </Button>
          ) : null}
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
