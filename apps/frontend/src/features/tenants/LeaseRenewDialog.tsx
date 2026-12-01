import type { LeaseRecord } from '@rent/shared-types';
import { type RenewLeaseInput, renewLeaseSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import type { z } from 'zod';
import { FormDialog, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';

type RenewFormInput = z.input<typeof renewLeaseSchema>;

interface LeaseRenewDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onRenewed: () => Promise<void>;
}

export function LeaseRenewDialog({ lease, onClose, onRenewed }: LeaseRenewDialogProps) {
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<RenewLeaseInput, RenewFormInput>(renewLeaseSchema, {
    defaultValues: {
      newEndDate: '',
      newMonthlyRent: '',
    },
  });

  useEffect(() => {
    if (!lease) return;
    reset({
      newEndDate: lease.endDate.slice(0, 10),
      newMonthlyRent: lease.monthlyRentCents / 100,
    });
  }, [lease, reset]);

  const onSubmit = async (values: RenewLeaseInput) => {
    if (!lease) return;
    try {
      await tenantsLeasesService.renewLease(lease.id, {
        newEndDate: values.newEndDate,
        newMonthlyRent: values.newMonthlyRent,
      });
      showToast(`Renewed ${lease.leaseNumber}`, 'success');
      onClose();
      await onRenewed();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to renew lease', 'error');
    }
  };

  return (
    <FormDialog
      open={Boolean(lease)}
      title={`Renew Lease ${lease?.leaseNumber ?? ''}`}
      submitLabel="Confirm Renewal"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField
        name="newEndDate"
        control={control}
        label="New End Date"
        type="date"
        required
      />
      <FormTextField
        name="newMonthlyRent"
        control={control}
        label="Updated Monthly Rent (ETB)"
        type="number"
      />
    </FormDialog>
  );
}
