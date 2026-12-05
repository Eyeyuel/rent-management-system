import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import { type AppLanguage, PAYMENT_METHODS, type RentChargeRecord } from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import { type RecordPaymentInput, recordPaymentSchema } from '@rent/shared-validation';
import { useEffect, useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  FormAutocompleteField,
  FormDialog,
  FormSelectField,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { financeService } from '../../services/finance.service.ts';

type PaymentFormInput = z.input<typeof recordPaymentSchema>;

export interface PaymentDialogPreset {
  leaseId: string;
  chargeId: string;
  leaseNumber?: string;
  tenantName?: string;
  roomNumber?: string;
  buildingName?: string;
  periodMonth?: string;
  periodStartDate?: string | null;
  periodEndDate?: string | null;
  cycleMonths?: number;
  dueDate?: string;
  outstandingCents?: number;
  amount?: number | string;
}

interface UnpaidInvoiceOption {
  chargeId: string;
  leaseId: string;
  leaseNumber: string;
  tenantName: string;
  roomNumber: string;
  buildingName: string;
  periodMonth: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  cycleMonths: number;
  dueDate: string;
  outstandingCents: number;
}

interface RecordPaymentDialogProps {
  open: boolean;
  charges: RentChargeRecord[];
  initialPreset: PaymentDialogPreset | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RecordPaymentDialog({
  open,
  charges,
  initialPreset,
  onClose,
  onSaved,
}: RecordPaymentDialogProps) {
  const { t, i18n } = useTranslation(['finance', 'common']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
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
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useZodForm<RecordPaymentInput, PaymentFormInput>(recordPaymentSchema, {
    defaultValues: {
      leaseId: '',
      chargeId: '',
      amount: '',
      paymentMethod: 'CASH',
      referenceNumber: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (initialPreset) {
      reset({
        leaseId: initialPreset.leaseId,
        chargeId: initialPreset.chargeId,
        amount:
          initialPreset.outstandingCents !== undefined
            ? initialPreset.outstandingCents / 100
            : (initialPreset.amount ?? ''),
        paymentMethod: 'CASH',
        referenceNumber: '',
      });
      return;
    }
    reset({
      leaseId: '',
      chargeId: '',
      amount: '',
      paymentMethod: 'CASH',
      referenceNumber: '',
    });
  }, [initialPreset, open, reset]);

  const unpaidInvoices = useMemo<UnpaidInvoiceOption[]>(() => {
    const base = charges
      .filter((c) => c.status === 'OPEN' && c.outstandingCents > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((c) => ({
        chargeId: c.id,
        leaseId: c.leaseId,
        leaseNumber: c.leaseNumber,
        tenantName: c.tenantName,
        roomNumber: c.roomNumber,
        buildingName: c.buildingName,
        periodMonth: c.periodMonth,
        periodStartDate: c.periodStartDate,
        periodEndDate: c.periodEndDate,
        cycleMonths: c.cycleMonths,
        dueDate: c.dueDate,
        outstandingCents: c.outstandingCents,
      }));

    if (initialPreset?.chargeId && !base.some((o) => o.chargeId === initialPreset.chargeId)) {
      const amountNum = Number(initialPreset.amount ?? 0);
      const fallbackCents =
        initialPreset.outstandingCents ??
        (Number.isFinite(amountNum) ? Math.round(amountNum * 100) : 0);
      return [
        {
          chargeId: initialPreset.chargeId,
          leaseId: initialPreset.leaseId,
          leaseNumber: initialPreset.leaseNumber ?? '',
          tenantName: initialPreset.tenantName ?? '',
          roomNumber: initialPreset.roomNumber ?? '',
          buildingName: initialPreset.buildingName ?? '',
          periodMonth: initialPreset.periodMonth ?? '',
          periodStartDate: initialPreset.periodStartDate ?? null,
          periodEndDate: initialPreset.periodEndDate ?? null,
          cycleMonths: initialPreset.cycleMonths ?? 1,
          dueDate: initialPreset.dueDate ?? '',
          outstandingCents: fallbackCents,
        },
        ...base,
      ];
    }

    return base;
  }, [charges, initialPreset]);

  const getTimingChip = (dueDate: string) => {
    const dueMs = new Date(dueDate).getTime();
    if (!Number.isFinite(dueMs)) return null;
    if (dueMs < startOfTodayMs) {
      return { label: t('finance:timing.overdue'), color: 'error' as const };
    }
    if (dueMs <= endOfTodayMs) {
      return { label: t('finance:timing.dueToday'), color: 'warning' as const };
    }
    return { label: t('finance:timing.scheduled'), color: 'default' as const };
  };

  const formatPeriodBadge = (
    inv: Pick<
      UnpaidInvoiceOption,
      'periodMonth' | 'periodStartDate' | 'periodEndDate' | 'cycleMonths'
    >,
  ) =>
    inv.periodStartDate && inv.periodEndDate
      ? `${inv.periodStartDate.slice(0, 10)} → ${inv.periodEndDate.slice(0, 10)}`
      : inv.periodMonth;

  const selectedChargeId = useWatch({ control, name: 'chargeId' });
  const selectedInvoice = useMemo(
    () => unpaidInvoices.find((o) => o.chargeId === selectedChargeId) ?? null,
    [selectedChargeId, unpaidInvoices],
  );

  const methodOptions = useMemo(
    () => PAYMENT_METHODS.map((m) => ({ value: m, label: t(`common:status.${m}`) })),
    [t],
  );

  const onSubmit = async (values: RecordPaymentInput) => {
    try {
      await financeService.recordPayment({
        leaseId: values.leaseId,
        chargeId: values.chargeId,
        amount: values.amount,
        paymentMethod: values.paymentMethod,
        referenceNumber: values.referenceNumber || undefined,
      });
      showToast(t('finance:toasts.paymentSaved'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('finance:toasts.paymentError'), 'error');
    }
  };

  const selectedDualDate =
    selectedInvoice && selectedInvoice.dueDate
      ? formatDualCalendarDate(selectedInvoice.dueDate, dualLocale)
      : null;

  return (
    <FormDialog
      open={open}
      title={t('finance:form.recordRentPaymentTitle')}
      submitLabel={t('finance:form.postPayment')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormAutocompleteField<UnpaidInvoiceOption, PaymentFormInput>
        name="chargeId"
        control={control}
        label={t('finance:form.unpaidInvoice')}
        placeholder={t('finance:form.searchUnpaidInvoicePlaceholder')}
        noOptionsText={t('finance:form.noUnpaidInvoicesMatch')}
        options={unpaidInvoices}
        getOptionValue={(inv) => inv.chargeId}
        getOptionLabel={(inv) =>
          `${inv.tenantName} — ${t('finance:generate.roomLabel', { roomNumber: inv.roomNumber })} (${inv.periodMonth}) · ${formatMoney(inv.outstandingCents)}`
        }
        getOptionSearchText={(inv) =>
          [inv.tenantName, inv.roomNumber, inv.buildingName, inv.leaseNumber, inv.periodMonth].join(
            ' ',
          )
        }
        renderOption={(_props, inv) => {
          const timing = getTimingChip(inv.dueDate);
          return (
            <Stack
              direction="row"
              spacing={1}
              sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {inv.tenantName} ·{' '}
                  {t('finance:generate.roomLabel', { roomNumber: inv.roomNumber })}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  {inv.buildingName} · {formatPeriodBadge(inv)}
                  {inv.cycleMonths > 1
                    ? ` (${t('finance:cycleBadge', { months: inv.cycleMonths })})`
                    : ''}
                </Typography>
              </Box>
              <Stack spacing={0.25} sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
                <Typography
                  variant="body2"
                  color="primary.main"
                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatMoney(inv.outstandingCents)}
                </Typography>
                {timing ? (
                  <Chip size="small" variant="outlined" color={timing.color} label={timing.label} />
                ) : null}
              </Stack>
            </Stack>
          );
        }}
        onValueChange={(chargeId) => {
          const inv = unpaidInvoices.find((o) => o.chargeId === chargeId);
          if (inv) {
            setValue('leaseId', inv.leaseId, { shouldValidate: true });
            setValue('amount', inv.outstandingCents / 100, { shouldValidate: true });
          } else {
            setValue('leaseId', '');
            setValue('amount', '');
          }
        }}
        required
      />

      {selectedInvoice ? (
        <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.default' }}>
          <Stack spacing={0.5}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="caption" color="text.secondary">
                {t('finance:form.invoiceSummaryPeriod')}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 600 }}>
                {formatPeriodBadge(selectedInvoice)}
                {selectedInvoice.cycleMonths > 1
                  ? ` (${t('finance:cycleBadge', { months: selectedInvoice.cycleMonths })})`
                  : ''}{' '}
                · {selectedInvoice.leaseNumber}
              </Typography>
            </Stack>
            {selectedDualDate ? (
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">
                  {t('finance:form.invoiceSummaryDueDate')}
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  {selectedDualDate.ec
                    ? `${selectedDualDate.gc} (${selectedDualDate.ec})`
                    : selectedInvoice.dueDate.slice(0, 10)}
                </Typography>
              </Stack>
            ) : null}
            <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="caption" color="text.secondary">
                {t('finance:form.invoiceSummaryPayable')}
              </Typography>
              <Typography variant="body2" color="primary.main" sx={{ fontWeight: 700 }}>
                {formatMoney(selectedInvoice.outstandingCents)}
              </Typography>
            </Stack>
          </Stack>
        </Paper>
      ) : null}

      <FormTextField
        name="amount"
        control={control}
        label={t('finance:form.amount')}
        type="number"
        helperText={t('finance:form.fullPaymentOnlyHelper')}
        slotProps={{
          input: {
            readOnly: true,
          },
        }}
        sx={{
          '& .MuiInputBase-root': {
            bgcolor: 'action.hover',
          },
        }}
        required
      />
      <FormSelectField
        name="paymentMethod"
        control={control}
        label={t('finance:form.paymentMethod')}
        options={methodOptions}
      />
      <FormTextField
        name="referenceNumber"
        control={control}
        label={t('finance:form.referenceBankSlip')}
      />
    </FormDialog>
  );
}
