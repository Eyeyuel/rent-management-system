import type { RoomRecord, TenantRecord } from '@rent/shared-types';
import { formatCents } from '@rent/shared-utils';
import { type CreateLeaseInput, createLeaseSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';

type LeaseFormInput = z.input<typeof createLeaseSchema>;

interface LeaseFormDialogProps {
  open: boolean;
  vacantRooms: RoomRecord[];
  tenants: TenantRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function defaultStartAndEnd() {
  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { start, end };
}

export function LeaseFormDialog({
  open,
  vacantRooms,
  tenants,
  onClose,
  onSaved,
}: LeaseFormDialogProps) {
  const { showToast } = useToast();
  const { start, end } = defaultStartAndEnd();

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useZodForm<CreateLeaseInput, LeaseFormInput>(createLeaseSchema, {
    defaultValues: {
      roomId: '',
      tenantId: '',
      startDate: start,
      endDate: end,
      monthlyRent: '',
      deposit: 0,
      billingDay: 1,
    },
  });

  useEffect(() => {
    if (!open) return;
    const firstRoom = vacantRooms[0];
    const dates = defaultStartAndEnd();
    reset({
      roomId: firstRoom?.id ?? '',
      tenantId: tenants[0]?.id ?? '',
      startDate: dates.start,
      endDate: dates.end,
      monthlyRent: firstRoom ? firstRoom.monthlyRateCents / 100 : '',
      deposit: 0,
      billingDay: 1,
    });
  }, [open, reset, tenants, vacantRooms]);

  const roomOptions = useMemo(
    () =>
      vacantRooms.map((r) => ({
        value: r.id,
        label: `${r.buildingCode} — Room ${r.roomNumber} (${formatCents(r.monthlyRateCents)})`,
      })),
    [vacantRooms],
  );

  const tenantOptions = useMemo(
    () => tenants.map((t) => ({ value: t.id, label: `${t.fullName} (${t.phone})` })),
    [tenants],
  );

  const onSubmit = async (values: CreateLeaseInput) => {
    try {
      await tenantsLeasesService.createLease(values);
      showToast('Lease created and room marked OCCUPIED', 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create lease', 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title="Create Rental Lease"
      submitLabel="Create Lease"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="roomId"
        control={control}
        label="Vacant Room"
        options={roomOptions}
        onValueChange={(id) => {
          const room = vacantRooms.find((r) => r.id === id);
          if (room) {
            setValue('monthlyRent', room.monthlyRateCents / 100);
          }
        }}
        required
      />
      <FormSelectField
        name="tenantId"
        control={control}
        label="Tenant"
        options={tenantOptions}
        required
      />
      <FormTextField name="startDate" control={control} label="Start Date" type="date" required />
      <FormTextField name="endDate" control={control} label="End Date" type="date" required />
      <FormTextField
        name="monthlyRent"
        control={control}
        label="Monthly Rent (ETB)"
        type="number"
        required
      />
      <FormTextField
        name="deposit"
        control={control}
        label="Security Deposit (ETB)"
        type="number"
      />
      <FormTextField name="billingDay" control={control} label="Billing Day (1-28)" type="number" />
    </FormDialog>
  );
}
