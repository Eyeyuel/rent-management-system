import { type LeaseRecord, PAYMENT_METHODS } from '@rent/shared-types';
import { type RecordPaymentInput, recordPaymentSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { financeService } from '../../services/finance.service.ts';

type PaymentFormInput = z.input<typeof recordPaymentSchema>;

export interface PaymentDialogPreset {
  leaseId: string;
  chargeId?: string;
  amount?: number | string;
}

interface RecordPaymentDialogProps {
  open: boolean;
  leases: LeaseRecord[];
  initialPreset: PaymentDialogPreset | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RecordPaymentDialog({
  open,
  leases,
  initialPreset,
  onClose,
  onSaved,
}: RecordPaymentDialogProps) {
  const { t } = useTranslation(['finance', 'common']);
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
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
    const firstLease = leases[0];
    reset({
      leaseId: initialPreset?.leaseId ?? firstLease?.id ?? '',
      chargeId: initialPreset?.chargeId ?? '',
      amount: initialPreset?.amount ?? (firstLease ? firstLease.monthlyRentCents / 100 : ''),
      paymentMethod: 'CASH',
      referenceNumber: '',
    });
  }, [initialPreset, leases, open, reset]);

  const leaseOptions = useMemo(
    () =>
      leases.map((l) => ({
        value: l.id,
        label: t('finance:form.leaseOptionLabel', {
          leaseNumber: l.leaseNumber,
          tenantName: l.tenantName,
          roomNumber: l.roomNumber,
        }),
      })),
    [leases, t],
  );

  const methodOptions = useMemo(
    () => PAYMENT_METHODS.map((m) => ({ value: m, label: t(`common:status.${m}`) })),
    [t],
  );

  const onSubmit = async (values: RecordPaymentInput) => {
    try {
      await financeService.recordPayment({
        leaseId: values.leaseId,
        chargeId: values.chargeId || undefined,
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

  return (
    <FormDialog
      open={open}
      title={t('finance:form.recordRentPaymentTitle')}
      submitLabel={t('finance:form.postPayment')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="leaseId"
        control={control}
        label={t('finance:form.lease')}
        options={leaseOptions}
        required
      />
      <FormTextField
        name="amount"
        control={control}
        label={t('finance:form.amount')}
        type="number"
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
