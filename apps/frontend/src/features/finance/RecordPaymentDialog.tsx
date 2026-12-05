import {
  Autocomplete,
  Box,
  Chip,
  Divider,
  Grid,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  type AppLanguage,
  ETHIOPIAN_BANKS,
  PAYMENT_METHODS,
  type PaymentMethod,
  type RentChargeRecord,
} from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import { type RecordPaymentInput, recordPaymentSchema } from '@rent/shared-validation';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormAutocompleteField,
  FormDialog,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';
import { financeService } from '../../services/finance.service.ts';
import { BankIcon } from './BankIcon.tsx';

type PaymentFormInput = z.input<typeof recordPaymentSchema>;

export interface PaymentDialogPreset {
  leaseId: string;
  chargeId: string;
  leaseNumber?: string;
  tenantName?: string;
  tenantBrandName?: string | null;
  tenantTinNumber?: string | null;
  roomNumber?: string;
  buildingName?: string;
  periodMonth?: string;
  periodStartDate?: string | null;
  periodEndDate?: string | null;
  cycleMonths?: number;
  dueDate?: string;
  baseRentCents?: number;
  utilitiesTotalCents?: number;
  vatRateBps?: number;
  vatCents?: number;
  withholdingRateBps?: number;
  withholdingCents?: number;
  outstandingCents?: number;
  amount?: number | string;
}

interface UnpaidInvoiceOption {
  chargeId: string;
  leaseId: string;
  leaseNumber: string;
  tenantName: string;
  tenantBrandName: string | null;
  tenantTinNumber: string | null;
  roomNumber: string;
  buildingName: string;
  periodMonth: string;
  periodStartDate: string | null;
  periodEndDate: string | null;
  cycleMonths: number;
  dueDate: string;
  baseRentCents: number;
  utilitiesTotalCents: number;
  vatRateBps: number;
  vatCents: number;
  withholdingRateBps: number;
  withholdingCents: number;
  outstandingCents: number;
}

interface RecordPaymentDialogProps {
  open: boolean;
  charges: RentChargeRecord[];
  initialPreset: PaymentDialogPreset | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function formatRatePercent(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/\.?0+$/, '');
}

function cleanOptionalText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

interface BankAutocompleteFieldProps {
  control: ReturnType<typeof useZodForm<RecordPaymentInput, PaymentFormInput>>['control'];
  label: string;
  placeholder: string;
  translateValidation: (message: string | undefined) => string | undefined;
}

function BankAutocompleteField({
  control,
  label,
  placeholder,
  translateValidation,
}: BankAutocompleteFieldProps) {
  return (
    <Controller
      name="bankName"
      control={control}
      render={({ field, fieldState }) => {
        const textValue = typeof field.value === 'string' ? field.value : '';
        return (
          <Autocomplete<string, false, false, true>
            freeSolo
            options={[...ETHIOPIAN_BANKS]}
            value={textValue}
            inputValue={textValue}
            onChange={(_e, next) => field.onChange(next ?? '')}
            onInputChange={(_e, next) => field.onChange(next)}
            renderOption={(props, option) => {
              const { key, ...optionProps } = props;
              return (
                <Box
                  component="li"
                  key={key}
                  {...optionProps}
                  sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}
                >
                  <BankIcon bankName={option} size={22} />
                  <Typography variant="body2" noWrap>
                    {option}
                  </Typography>
                </Box>
              );
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label={label}
                placeholder={placeholder}
                size="small"
                error={Boolean(fieldState.error)}
                helperText={
                  fieldState.error?.message
                    ? translateValidation(fieldState.error.message)
                    : undefined
                }
                slotProps={{
                  ...params.slotProps,
                  input: {
                    ...params.slotProps.input,
                    startAdornment: textValue.trim() ? (
                      <>
                        <InputAdornment position="start" sx={{ mr: 0.25 }}>
                          <BankIcon bankName={textValue} size={20} />
                        </InputAdornment>
                        {params.slotProps.input.startAdornment}
                      </>
                    ) : (
                      params.slotProps.input.startAdornment
                    ),
                  },
                }}
              />
            )}
          />
        );
      }}
    />
  );
}

export function RecordPaymentDialog({
  open,
  charges,
  initialPreset,
  onClose,
  onSaved,
}: RecordPaymentDialogProps) {
  const { t, i18n } = useTranslation(['finance', 'tenants', 'common']);
  const { t: tValidation } = useTranslation('validation');
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();

  const [{ todayIso, startOfTodayMs, endOfTodayMs }] = useState(() => {
    const now = new Date();
    return {
      todayIso: now.toISOString().slice(0, 10),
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
      bankName: '',
      chequeNumber: '',
      referenceNumber: '',
      paidAt: todayIso,
      depositDate: '',
      reason: '',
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
        bankName: '',
        chequeNumber: '',
        referenceNumber: '',
        paidAt: todayIso,
        depositDate: '',
        reason: '',
      });
      return;
    }
    reset({
      leaseId: '',
      chargeId: '',
      amount: '',
      paymentMethod: 'CASH',
      bankName: '',
      chequeNumber: '',
      referenceNumber: '',
      paidAt: todayIso,
      depositDate: '',
      reason: '',
    });
  }, [initialPreset, open, reset, todayIso]);

  const unpaidInvoices = useMemo<UnpaidInvoiceOption[]>(() => {
    const base = charges
      .filter((c) => c.status === 'OPEN' && c.outstandingCents > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((c) => ({
        chargeId: c.id,
        leaseId: c.leaseId,
        leaseNumber: c.leaseNumber,
        tenantName: c.tenantName,
        tenantBrandName: c.tenantBrandName,
        tenantTinNumber: c.tenantTinNumber,
        roomNumber: c.roomNumber,
        buildingName: c.buildingName,
        periodMonth: c.periodMonth,
        periodStartDate: c.periodStartDate,
        periodEndDate: c.periodEndDate,
        cycleMonths: c.cycleMonths,
        dueDate: c.dueDate,
        baseRentCents: c.baseRentCents,
        utilitiesTotalCents: c.utilitiesTotalCents,
        vatRateBps: c.vatRateBps,
        vatCents: c.vatCents,
        withholdingRateBps: c.withholdingRateBps,
        withholdingCents: c.withholdingCents,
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
          tenantBrandName: initialPreset.tenantBrandName ?? null,
          tenantTinNumber: initialPreset.tenantTinNumber ?? null,
          roomNumber: initialPreset.roomNumber ?? '',
          buildingName: initialPreset.buildingName ?? '',
          periodMonth: initialPreset.periodMonth ?? '',
          periodStartDate: initialPreset.periodStartDate ?? null,
          periodEndDate: initialPreset.periodEndDate ?? null,
          cycleMonths: initialPreset.cycleMonths ?? 1,
          dueDate: initialPreset.dueDate ?? '',
          baseRentCents: initialPreset.baseRentCents ?? fallbackCents,
          utilitiesTotalCents: initialPreset.utilitiesTotalCents ?? 0,
          vatRateBps: initialPreset.vatRateBps ?? 0,
          vatCents: initialPreset.vatCents ?? 0,
          withholdingRateBps: initialPreset.withholdingRateBps ?? 0,
          withholdingCents: initialPreset.withholdingCents ?? 0,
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
  const watchedMethod = useWatch({ control, name: 'paymentMethod' }) ?? 'CASH';
  const watchedPaidAt = useWatch({ control, name: 'paidAt' });
  const watchedDepositDate = useWatch({ control, name: 'depositDate' });

  const selectedInvoice = useMemo(
    () => unpaidInvoices.find((o) => o.chargeId === selectedChargeId) ?? null,
    [selectedChargeId, unpaidInvoices],
  );

  const onSubmit = async (values: RecordPaymentInput) => {
    const method = values.paymentMethod;
    const isBankOrCheque = method === 'BANK_TRANSFER' || method === 'CHECK';
    const supportsBank = isBankOrCheque || method === 'MOBILE_MONEY';

    try {
      await financeService.recordPayment({
        leaseId: values.leaseId,
        chargeId: values.chargeId,
        amount: values.amount,
        paymentMethod: method,
        bankName: supportsBank ? cleanOptionalText(values.bankName) : undefined,
        chequeNumber: method === 'CHECK' ? cleanOptionalText(values.chequeNumber) : undefined,
        referenceNumber: cleanOptionalText(values.referenceNumber),
        paidAt: cleanOptionalText(values.paidAt),
        depositDate: isBankOrCheque ? cleanOptionalText(values.depositDate) : undefined,
        reason: cleanOptionalText(values.reason),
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
      maxWidth="md"
      title={t('finance:form.recordRentPaymentTitle')}
      submitLabel={t('finance:form.postPayment')}
      isSubmitting={isSubmitting}
      submitDisabled={!selectedInvoice}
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
          [
            inv.tenantName,
            inv.tenantBrandName ?? '',
            inv.tenantTinNumber ?? '',
            inv.roomNumber,
            inv.buildingName,
            inv.leaseNumber,
            inv.periodMonth,
          ].join(' ')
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

      <Grid container spacing={2.5} sx={{ alignItems: 'stretch' }}>
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper
            variant="outlined"
            sx={{ p: 2, height: '100%', bgcolor: 'background.default', borderRadius: 1.5 }}
          >
            <Stack spacing={1.5}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t('finance:form.invoiceSummarySection')}
              </Typography>

              {selectedInvoice ? (
                <>
                  <Stack spacing={0.75}>
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block' }}
                      >
                        {t('finance:form.tenantCompanyLabel')}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {selectedInvoice.tenantName}
                      </Typography>
                      {selectedInvoice.tenantBrandName &&
                      selectedInvoice.tenantBrandName !== selectedInvoice.tenantName ? (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block' }}
                        >
                          {selectedInvoice.tenantBrandName}
                        </Typography>
                      ) : null}
                      {selectedInvoice.tenantTinNumber ? (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}
                        >
                          {t('finance:form.tinLabel')}: {selectedInvoice.tenantTinNumber}
                        </Typography>
                      ) : null}
                    </Box>

                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="caption" color="text.secondary">
                        {selectedInvoice.buildingName} ·{' '}
                        {t('finance:generate.roomLabel', {
                          roomNumber: selectedInvoice.roomNumber,
                        })}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {selectedInvoice.leaseNumber}
                      </Typography>
                    </Stack>

                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="caption" color="text.secondary">
                        {t('finance:form.invoiceSummaryPeriod')}
                      </Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600, textAlign: 'right' }}>
                        {formatPeriodBadge(selectedInvoice)}
                        {selectedInvoice.cycleMonths > 1
                          ? ` (${t('finance:cycleBadge', { months: selectedInvoice.cycleMonths })})`
                          : ''}
                      </Typography>
                    </Stack>

                    {selectedDualDate ? (
                      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                        <Typography variant="caption" color="text.secondary">
                          {t('finance:form.invoiceSummaryDueDate')}
                        </Typography>
                        <Typography variant="caption" sx={{ fontWeight: 600, textAlign: 'right' }}>
                          {selectedDualDate.ec
                            ? `${selectedDualDate.gc} (${selectedDualDate.ec})`
                            : selectedInvoice.dueDate.slice(0, 10)}
                        </Typography>
                      </Stack>
                    ) : null}
                  </Stack>

                  <Divider />

                  <Stack spacing={0.75}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="body2" color="text.secondary">
                        {t('finance:form.breakdownBaseRent')}
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatMoney(selectedInvoice.baseRentCents)}
                      </Typography>
                    </Stack>

                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="body2" color="text.secondary">
                        {t('finance:form.breakdownUtilities')}
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatMoney(selectedInvoice.utilitiesTotalCents)}
                      </Typography>
                    </Stack>

                    {selectedInvoice.vatRateBps > 0 || selectedInvoice.vatCents > 0 ? (
                      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                        <Typography variant="body2" color="text.secondary">
                          {t('finance:form.breakdownVat', {
                            rate: formatRatePercent(selectedInvoice.vatRateBps || 1500),
                          })}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}
                        >
                          + {formatMoney(selectedInvoice.vatCents)}
                        </Typography>
                      </Stack>
                    ) : null}

                    {selectedInvoice.withholdingRateBps > 0 ||
                    selectedInvoice.withholdingCents > 0 ? (
                      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}>
                        <Typography variant="body2" color="text.secondary">
                          {t('finance:form.breakdownWithholding', {
                            rate: formatRatePercent(selectedInvoice.withholdingRateBps),
                          })}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="warning.main"
                          sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}
                        >
                          - {formatMoney(selectedInvoice.withholdingCents)}
                        </Typography>
                      </Stack>
                    ) : null}

                    <Divider />

                    <Stack
                      direction="row"
                      sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}
                    >
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {t('finance:form.invoiceSummaryPayable')}
                      </Typography>
                      <Typography
                        variant="subtitle1"
                        color="primary.main"
                        sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatMoney(selectedInvoice.outstandingCents)}
                      </Typography>
                    </Stack>
                  </Stack>

                  <Typography variant="caption" color="text.secondary" sx={{ pt: 0.5 }}>
                    {t('finance:form.taxManagedByLeaseNote')}
                  </Typography>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {t('finance:form.selectInvoiceHint')}
                </Typography>
              )}
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 7 }}>
          <Stack spacing={2}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {t('finance:form.settlementSection')}
            </Typography>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}
              >
                {t('finance:form.paymentMethod')} *
              </Typography>
              <Controller
                name="paymentMethod"
                control={control}
                render={({ field }) => (
                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    color="primary"
                    aria-label={t('finance:form.paymentMethod')}
                    value={field.value}
                    onChange={(_e, next: PaymentMethod | null) => {
                      if (!next) return;
                      field.onChange(next);
                      if ((next === 'BANK_TRANSFER' || next === 'CHECK') && !watchedDepositDate) {
                        setValue('depositDate', watchedPaidAt || todayIso);
                      }
                    }}
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <ToggleButton
                        key={method}
                        value={method}
                        sx={{ textTransform: 'none', fontWeight: 600, py: 0.75 }}
                      >
                        {t(`common:status.${method}`)}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                )}
              />
            </Box>

            <DualCalendarDateField
              name="paidAt"
              control={control}
              label={t('finance:form.paidDate')}
              required
            />

            {watchedMethod === 'BANK_TRANSFER' ? (
              <>
                <BankAutocompleteField
                  control={control}
                  label={t('finance:form.bankName')}
                  placeholder={t('finance:form.bankPlaceholder')}
                  translateValidation={(msg) => translateValidationMessage(tValidation, msg)}
                />
                <FormTextField
                  name="referenceNumber"
                  control={control}
                  label={t('finance:form.creditTransferRef')}
                />
                <DualCalendarDateField
                  name="depositDate"
                  control={control}
                  label={t('finance:form.depositDate')}
                />
              </>
            ) : watchedMethod === 'CHECK' ? (
              <>
                <BankAutocompleteField
                  control={control}
                  label={t('finance:form.bankName')}
                  placeholder={t('finance:form.bankPlaceholder')}
                  translateValidation={(msg) => translateValidationMessage(tValidation, msg)}
                />
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormTextField
                      name="chequeNumber"
                      control={control}
                      label={t('finance:form.chequeNumber')}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormTextField
                      name="referenceNumber"
                      control={control}
                      label={t('finance:form.paymentReference')}
                    />
                  </Grid>
                </Grid>
                <DualCalendarDateField
                  name="depositDate"
                  control={control}
                  label={t('finance:form.depositDate')}
                />
              </>
            ) : watchedMethod === 'MOBILE_MONEY' ? (
              <>
                <FormTextField
                  name="referenceNumber"
                  control={control}
                  label={t('finance:form.mobileTransactionRef')}
                />
                <FormTextField
                  name="bankName"
                  control={control}
                  label={t('finance:form.mobileProviderLabel')}
                  placeholder={t('finance:form.mobileProviderPlaceholder')}
                />
              </>
            ) : (
              <FormTextField
                name="referenceNumber"
                control={control}
                label={t('finance:form.paymentReference')}
              />
            )}

            <FormTextField
              name="reason"
              control={control}
              label={t('finance:form.remarkNotes')}
              placeholder={t('finance:form.remarkPlaceholder')}
              multiline
              minRows={2}
            />
          </Stack>
        </Grid>
      </Grid>
    </FormDialog>
  );
}
