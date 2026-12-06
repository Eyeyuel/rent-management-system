import {
  Autocomplete,
  Box,
  Grid,
  InputAdornment,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  ETHIOPIAN_BANKS,
  type LeaseRecord,
  PAYMENT_METHODS,
  type PaymentMethod,
} from '@rent/shared-types';
import { type RecordDepositInput, recordDepositSchema } from '@rent/shared-validation';
import { useEffect, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormDialog,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { financeService } from '../../services/finance.service.ts';
import { translateValidationMessage } from '../../i18n/translate-validation.ts';
import { BankIcon } from '../finance/BankIcon.tsx';

type DepositFormInput = z.input<typeof recordDepositSchema>;

interface RecordDepositDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function cleanOptional(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function RecordDepositDialog({ lease, onClose, onSaved }: RecordDepositDialogProps) {
  const { t } = useTranslation(['tenants', 'finance', 'common']);
  const { t: tValidation } = useTranslation('validation');
  const { showToast } = useToast();
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useZodForm<RecordDepositInput, DepositFormInput>(recordDepositSchema, {
    defaultValues: {
      leaseId: '',
      amount: '',
      paymentMethod: 'BANK_TRANSFER',
      bankName: '',
      chequeNumber: '',
      referenceNumber: '',
      paidAt: todayIso,
      depositDate: todayIso,
      reason: '',
    },
  });

  useEffect(() => {
    if (!lease) return;
    reset({
      leaseId: lease.id,
      amount: lease.depositCents > 0 ? lease.depositCents / 100 : '',
      paymentMethod: 'BANK_TRANSFER',
      bankName: '',
      chequeNumber: '',
      referenceNumber: '',
      paidAt: todayIso,
      depositDate: todayIso,
      reason: '',
    });
  }, [lease, reset, todayIso]);

  const watchedMethod = useWatch({ control, name: 'paymentMethod' }) ?? 'BANK_TRANSFER';
  const watchedPaidAt = useWatch({ control, name: 'paidAt' });
  const watchedDepositDate = useWatch({ control, name: 'depositDate' });

  const onSubmit = async (values: RecordDepositInput) => {
    const method = values.paymentMethod;
    const isBankOrCheque = method === 'BANK_TRANSFER' || method === 'CHECK';
    const supportsBank = isBankOrCheque || method === 'MOBILE_MONEY';
    try {
      await financeService.recordDeposit({
        leaseId: values.leaseId,
        amount: values.amount,
        paymentMethod: method,
        bankName: supportsBank ? cleanOptional(values.bankName) : undefined,
        chequeNumber: method === 'CHECK' ? cleanOptional(values.chequeNumber) : undefined,
        referenceNumber: cleanOptional(values.referenceNumber),
        paidAt: cleanOptional(values.paidAt),
        depositDate: isBankOrCheque ? cleanOptional(values.depositDate) : undefined,
        reason: cleanOptional(values.reason),
      });
      showToast(t('tenants:deposit.savedToast'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('tenants:deposit.errorToast'), 'error');
    }
  };

  const supportsBank =
    watchedMethod === 'BANK_TRANSFER' ||
    watchedMethod === 'CHECK' ||
    watchedMethod === 'MOBILE_MONEY';

  return (
    <FormDialog
      open={Boolean(lease)}
      maxWidth="sm"
      title={t('tenants:deposit.dialogTitle', { leaseNumber: lease?.leaseNumber ?? '' })}
      submitLabel={t('tenants:deposit.submitButton')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
    >
      <Stack spacing={2}>
        <FormTextField
          name="amount"
          control={control}
          label={t('tenants:deposit.amountLabel')}
          type="number"
          slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
          required
        />

        <Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}
          >
            {t('tenants:deposit.paymentMethodLabel')} *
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
                aria-label={t('tenants:deposit.paymentMethodLabel')}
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
          label={t('tenants:deposit.paidAtLabel')}
          required
        />

        {supportsBank ? (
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
                      label={t('tenants:deposit.bankLabel')}
                      placeholder={t('tenants:deposit.bankPlaceholder')}
                      size="small"
                      error={Boolean(fieldState.error)}
                      helperText={
                        fieldState.error?.message
                          ? translateValidationMessage(tValidation, fieldState.error.message)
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
        ) : null}

        <Grid container spacing={1.5}>
          {watchedMethod === 'CHECK' ? (
            <Grid size={{ xs: 12, sm: 6 }}>
              <FormTextField
                name="chequeNumber"
                control={control}
                label={t('tenants:deposit.chequeLabel')}
              />
            </Grid>
          ) : null}
          <Grid size={{ xs: 12, sm: watchedMethod === 'CHECK' ? 6 : 12 }}>
            <FormTextField
              name="referenceNumber"
              control={control}
              label={t('tenants:deposit.referenceLabel')}
            />
          </Grid>
        </Grid>

        {watchedMethod === 'BANK_TRANSFER' || watchedMethod === 'CHECK' ? (
          <DualCalendarDateField
            name="depositDate"
            control={control}
            label={t('tenants:deposit.depositDateLabel')}
          />
        ) : null}

        <FormTextField
          name="reason"
          control={control}
          label={t('tenants:deposit.notesLabel')}
          multiline
          rows={2}
        />
      </Stack>
    </FormDialog>
  );
}
