import { type LeaseRecord, PAYMENT_METHODS } from '@rent/shared-types';
import { type RecordPaymentInput, recordPaymentSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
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
        label: `${l.leaseNumber} — ${l.tenantName} (Room ${l.roomNumber})`,
      })),
    [leases],
  );

  const methodOptions = useMemo(() => PAYMENT_METHODS.map((m) => ({ value: m, label: m })), []);

  const onSubmit = async (values: RecordPaymentInput) => {
    try {
      await financeService.recordPayment({
        leaseId: values.leaseId,
        chargeId: values.chargeId || undefined,
        amount: values.amount,
        paymentMethod: values.paymentMethod,
        referenceNumber: values.referenceNumber || undefined,
      });
      showToast('Payment appended to ledger', 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to record payment', 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title="Record Rent Payment"
      submitLabel="Post Payment"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="leaseId"
        control={control}
        label="Lease"
        options={leaseOptions}
        required
      />
      <FormTextField name="amount" control={control} label="Amount (ETB)" type="number" required />
      <FormSelectField
        name="paymentMethod"
        control={control}
        label="Payment Method"
        options={methodOptions}
      />
      <FormTextField name="referenceNumber" control={control} label="Reference / Bank Slip #" />
    </FormDialog>
  );
}
