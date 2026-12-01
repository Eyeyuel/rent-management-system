import type { LeaseRecord } from '@rent/shared-types';
import { type CreateAdjustmentInput, createAdjustmentSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { financeService } from '../../services/finance.service.ts';

type AdjustmentFormInput = z.input<typeof createAdjustmentSchema>;

interface PostAdjustmentDialogProps {
  open: boolean;
  leases: LeaseRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function PostAdjustmentDialog({
  open,
  leases,
  onClose,
  onSaved,
}: PostAdjustmentDialogProps) {
  const { t } = useTranslation('finance');
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateAdjustmentInput, AdjustmentFormInput>(createAdjustmentSchema, {
    defaultValues: {
      leaseId: '',
      amount: '',
      reason: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      leaseId: leases[0]?.id ?? '',
      amount: '',
      reason: '',
    });
  }, [leases, open, reset]);

  const leaseOptions = useMemo(
    () =>
      leases.map((l) => ({
        value: l.id,
        label: `${l.leaseNumber} — ${l.tenantName}`,
      })),
    [leases],
  );

  const onSubmit = async (values: CreateAdjustmentInput) => {
    try {
      await financeService.createAdjustment(values);
      showToast(t('toasts.adjustmentSaved'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.adjustmentError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={t('form.postAdjustmentTitle')}
      submitLabel={t('postAdjustment')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="leaseId"
        control={control}
        label={t('form.lease')}
        options={leaseOptions}
        required
      />
      <FormTextField
        name="amount"
        control={control}
        label={t('form.adjustmentAmount')}
        type="number"
        helperText={t('form.adjustmentHelper')}
        required
      />
      <FormTextField name="reason" control={control} label={t('form.reason')} required />
    </FormDialog>
  );
}
