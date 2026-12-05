import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import {
  Alert,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import type { AppLanguage, LeaseRecord } from '@rent/shared-types';
import {
  addLeaseMonthsIso,
  buildLeaseInvoiceSchedule,
  formatDualCalendarDate,
} from '@rent/shared-utils';
import { type RenewLeaseInput, renewLeaseSchema } from '@rent/shared-validation';
import { useEffect, useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormDialog,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { useAppStore } from '../../stores/app-store.ts';

type RenewFormInput = z.input<typeof renewLeaseSchema>;

const RENEWAL_PRESETS = [6, 12, 24] as const;
const PAYMENT_CYCLE_PRESETS = [1, 3, 6, 12] as const;

interface LeaseRenewDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onRenewed: () => Promise<void>;
}

export function LeaseRenewDialog({ lease, onClose, onRenewed }: LeaseRenewDialogProps) {
  if (!lease) {
    return null;
  }
  return (
    <LeaseRenewDialogContent key={lease.id} lease={lease} onClose={onClose} onRenewed={onRenewed} />
  );
}

function LeaseRenewDialogContent({
  lease,
  onClose,
  onRenewed,
}: {
  lease: LeaseRecord;
  onClose: () => void;
  onRenewed: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation('tenants');
  const language = useAppStore((s) => s.language);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
  const [cycleInput, setCycleInput] = useState<string>(String(lease.paymentFrequencyMonths || 1));

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useZodForm<RenewLeaseInput, RenewFormInput>(renewLeaseSchema, {
    defaultValues: {
      newEndDate: addLeaseMonthsIso(lease.endDate.slice(0, 10), 12) || lease.endDate.slice(0, 10),
      newMonthlyRent: lease.monthlyRentCents / 100,
      newPaymentFrequencyMonths: lease.paymentFrequencyMonths || 1,
      notes: '',
    },
  });

  const watchedRent = useWatch({ control, name: 'newMonthlyRent' });
  const watchedEndDate = useWatch({ control, name: 'newEndDate' });
  const watchedCycle = useWatch({ control, name: 'newPaymentFrequencyMonths' });

  useEffect(() => {
    reset({
      newEndDate: addLeaseMonthsIso(lease.endDate.slice(0, 10), 12) || lease.endDate.slice(0, 10),
      newMonthlyRent: lease.monthlyRentCents / 100,
      newPaymentFrequencyMonths: lease.paymentFrequencyMonths || 1,
      notes: '',
    });
  }, [lease, reset]);

  const currentRentCents = lease.monthlyRentCents;
  const parsedRent = Number(watchedRent);
  const nextRentCents =
    Number.isFinite(parsedRent) && parsedRent > 0 ? Math.round(parsedRent * 100) : currentRentCents;
  const rentDeltaCents = nextRentCents - currentRentCents;

  const parsedCycle = Math.min(
    60,
    Math.max(1, Number.parseInt(String(watchedCycle ?? lease.paymentFrequencyMonths), 10) || 1),
  );

  const renewalSchedulePreview = useMemo(() => {
    if (!watchedEndDate) return [];
    return buildLeaseInvoiceSchedule({
      startDate: lease.endDate,
      endDate: watchedEndDate,
      paymentFrequencyMonths: parsedCycle,
      billingDay: lease.billingDay,
      monthlyRentCents: nextRentCents,
      vatEnabled: lease.vatEnabled,
      withholdingRateBps: lease.withholdingRateBps,
      roomSizeSqm: lease.roomSizeSqm ?? null,
      utilities: lease.utilities.map((u) => ({
        id: u.id,
        name: u.name,
        lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
        billingMode: u.billingMode,
        fixedAmountCents: u.fixedAmountCents,
        unitRateCents: u.unitRateCents,
        isEnabled: u.isEnabled,
      })),
    });
  }, [lease, nextRentCents, parsedCycle, watchedEndDate]);

  const onSubmit = async (values: RenewLeaseInput) => {
    try {
      await tenantsLeasesService.renewLease(lease.id, {
        newEndDate: values.newEndDate,
        newMonthlyRent: values.newMonthlyRent,
        newPaymentFrequencyMonths: parsedCycle,
        notes: values.notes?.trim() || undefined,
      });
      showToast(t('toasts.leaseRenewed', { leaseNumber: lease.leaseNumber }), 'success');
      onClose();
      await onRenewed();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.leaseRenewError'), 'error');
    }
  };

  const currentEndDual = formatDualCalendarDate(lease.endDate, language);

  return (
    <FormDialog
      open
      maxWidth="md"
      title={t('form.renewTitle', { leaseNumber: lease.leaseNumber })}
      submitLabel={t('form.confirmRenewal')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <Stack spacing={2}>
        <Alert severity="info" variant="outlined" sx={{ py: 0.75 }}>
          {t('form.renewCurrentSummary', {
            endDate: currentEndDual.ec
              ? `${currentEndDual.gc} (${currentEndDual.ec} EC)`
              : currentEndDual.gc,
            rent: formatMoney(lease.monthlyRentCents),
            count: lease.renewals.length,
          })}
        </Alert>

        <Stack
          direction="row"
          spacing={0.75}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {t('form.extendByLabel')}
          </Typography>
          {RENEWAL_PRESETS.map((months) => (
            <Chip
              key={months}
              size="small"
              clickable
              variant="outlined"
              label={t('form.extendMonthsChip', { months })}
              onClick={() => {
                const next = addLeaseMonthsIso(lease.endDate.slice(0, 10), months);
                if (next) {
                  setValue('newEndDate', next, { shouldValidate: true, shouldDirty: true });
                }
              }}
            />
          ))}
        </Stack>

        <DualCalendarDateField
          name="newEndDate"
          control={control}
          label={t('form.newEndDate')}
          required
        />

        <Stack spacing={0.75}>
          <FormTextField
            name="newMonthlyRent"
            control={control}
            label={t('form.updatedMonthlyRent')}
            type="number"
          />
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip
              size="small"
              variant="outlined"
              color={rentDeltaCents > 0 ? 'info' : rentDeltaCents < 0 ? 'warning' : 'default'}
              label={
                rentDeltaCents === 0
                  ? t('form.rentDeltaUnchanged')
                  : t('form.rentDeltaChange', {
                      sign: rentDeltaCents > 0 ? '+' : '-',
                      amount: formatMoney(Math.abs(rentDeltaCents)),
                    })
              }
            />
          </Stack>
        </Stack>

        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            useFlexGap
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {t('form.renewalCycleLabel')}
            </Typography>
            {PAYMENT_CYCLE_PRESETS.map((months) => (
              <Chip
                key={months}
                size="small"
                clickable
                label={t('form.cycleMonthsChip', { months })}
                color={parsedCycle === months ? 'primary' : 'default'}
                variant={parsedCycle === months ? 'filled' : 'outlined'}
                onClick={() => {
                  setCycleInput(String(months));
                  setValue('newPaymentFrequencyMonths', months, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                }}
              />
            ))}
            <TextField
              type="number"
              size="small"
              label={t('form.cycleCustomMonthsLabel')}
              value={cycleInput}
              onChange={(e) => {
                const val = e.target.value;
                setCycleInput(val);
                const parsed = Number.parseInt(val, 10);
                if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 60) {
                  setValue('newPaymentFrequencyMonths', parsed, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                }
              }}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: 1, max: 60 },
              }}
              sx={{ width: 108 }}
            />
          </Stack>
        </Paper>

        {renewalSchedulePreview.length > 0 ? (
          <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.default' }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
              <ReceiptLongOutlinedIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t('form.renewalSchedulePreviewTitle', { count: renewalSchedulePreview.length })}
              </Typography>
            </Stack>
            <TableContainer sx={{ maxHeight: 180 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('form.schedulePreviewColIndex')}</TableCell>
                    <TableCell>{t('form.schedulePreviewColCoverage')}</TableCell>
                    <TableCell>{t('form.schedulePreviewColCycle')}</TableCell>
                    <TableCell>{t('form.schedulePreviewColDue')}</TableCell>
                    <TableCell align="right">{t('form.schedulePreviewColTotal')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {renewalSchedulePreview.map((inv) => {
                    const dualDue = formatDualCalendarDate(inv.dueDate, dualLocale);
                    return (
                      <TableRow key={`${inv.index}-${inv.periodMonth}`} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{inv.index}</TableCell>
                        <TableCell>
                          {inv.periodStartDate.slice(0, 10)} → {inv.periodEndDate.slice(0, 10)}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={t('form.cycleMonthsChip', { months: inv.cycleMonths })}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.secondary">
                            {dualDue.ec
                              ? `${dualDue.gc} (${dualDue.ec})`
                              : inv.dueDate.slice(0, 10)}
                          </Typography>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatMoney(inv.amountCents)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        ) : null}

        <FormTextField
          name="notes"
          control={control}
          label={t('form.renewalNotes')}
          multiline
          minRows={2}
        />
      </Stack>
    </FormDialog>
  );
}
