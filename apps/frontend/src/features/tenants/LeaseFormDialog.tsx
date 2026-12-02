import { Alert, Divider, FormControlLabel, FormHelperText, Stack, Switch } from '@mui/material';
import type { BuildingRecord, RoomRecord, TenantRecord } from '@rent/shared-types';
import { type CreateLeaseInput, createLeaseSchema } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';

type LeaseFormInput = z.input<typeof createLeaseSchema>;

interface LeaseFormDialogProps {
  open: boolean;
  vacantRooms: RoomRecord[];
  tenants: TenantRecord[];
  buildings?: BuildingRecord[];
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
  buildings = [],
  onClose,
  onSaved,
}: LeaseFormDialogProps) {
  const { t } = useTranslation('tenants');
  const formatMoney = useFormatMoney();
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
      vatEnabled: false,
      withholdingRatePercent: 0,
    },
  });

  const selectedRoomId = useWatch({ control, name: 'roomId' });
  const selectedRoom = vacantRooms.find((r) => r.id === selectedRoomId) ?? vacantRooms[0];
  const selectedBuildingId = selectedRoom?.buildingId ?? '';

  const utilitiesQuery = useQuery({
    queryKey: queryKeys.buildingUtilities(selectedBuildingId),
    queryFn: () => buildingsService.listUtilities(selectedBuildingId),
    enabled: open && Boolean(selectedBuildingId),
  });

  useEffect(() => {
    if (!open) return;
    const firstRoom = vacantRooms[0];
    const initialBuilding = buildings.find((b) => b.id === firstRoom?.buildingId);
    const dates = defaultStartAndEnd();
    reset({
      roomId: firstRoom?.id ?? '',
      tenantId: tenants[0]?.id ?? '',
      startDate: dates.start,
      endDate: dates.end,
      monthlyRent: firstRoom ? firstRoom.monthlyRateCents / 100 : '',
      deposit: 0,
      billingDay: 1,
      vatEnabled: initialBuilding?.defaultVatEnabled ?? false,
      withholdingRatePercent: initialBuilding ? initialBuilding.defaultWithholdingRateBps / 100 : 0,
    });
  }, [buildings, open, reset, tenants, vacantRooms]);

  const activeTemplateCount = (utilitiesQuery.data ?? []).filter((u) => u.isActive).length;

  const roomOptions = useMemo(
    () =>
      vacantRooms.map((r) => ({
        value: r.id,
        label:
          r.sizeSqm !== null
            ? t('form.roomOptionWithSizeLabel', {
                buildingCode: r.buildingCode,
                roomNumber: r.roomNumber,
                size: r.sizeSqm,
                rate: formatMoney(r.monthlyRateCents),
              })
            : t('form.roomOptionLabel', {
                buildingCode: r.buildingCode,
                roomNumber: r.roomNumber,
                rate: formatMoney(r.monthlyRateCents),
              }),
      })),
    [formatMoney, t, vacantRooms],
  );

  const tenantOptions = useMemo(
    () => tenants.map((item) => ({ value: item.id, label: `${item.fullName} (${item.phone})` })),
    [tenants],
  );

  const onSubmit = async (values: CreateLeaseInput) => {
    try {
      await tenantsLeasesService.createLease(values);
      showToast(t('toasts.leaseCreated'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.leaseCreateError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={t('form.createRentalLease')}
      submitLabel={t('form.createLease')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormSelectField
        name="roomId"
        control={control}
        label={t('form.vacantRoom')}
        options={roomOptions}
        onValueChange={(id) => {
          const room = vacantRooms.find((r) => r.id === id);
          if (room) {
            setValue('monthlyRent', room.monthlyRateCents / 100);
            const bld = buildings.find((b) => b.id === room.buildingId);
            if (bld) {
              setValue('vatEnabled', bld.defaultVatEnabled);
              setValue('withholdingRatePercent', bld.defaultWithholdingRateBps / 100);
            }
          }
        }}
        required
      />
      <FormSelectField
        name="tenantId"
        control={control}
        label={t('form.tenant')}
        options={tenantOptions}
        required
      />
      <FormTextField
        name="startDate"
        control={control}
        label={t('form.startDate')}
        type="date"
        required
      />
      <FormTextField
        name="endDate"
        control={control}
        label={t('form.endDate')}
        type="date"
        required
      />
      <FormTextField
        name="monthlyRent"
        control={control}
        label={t('form.monthlyRent')}
        type="number"
        required
      />
      <FormTextField
        name="deposit"
        control={control}
        label={t('form.securityDeposit')}
        type="number"
      />
      <FormTextField
        name="billingDay"
        control={control}
        label={t('form.billingDayRange')}
        type="number"
      />
      <Divider sx={{ my: 0.5 }} />
      <Controller
        name="vatEnabled"
        control={control}
        render={({ field }) => (
          <Stack spacing={0.25}>
            <FormControlLabel
              control={
                <Switch
                  checked={Boolean(field.value)}
                  onChange={(_, checked) => field.onChange(checked)}
                />
              }
              label={t('form.enableVat15')}
            />
            <FormHelperText sx={{ mt: 0 }}>{t('form.taxMathNote')}</FormHelperText>
          </Stack>
        )}
      />
      <FormTextField
        name="withholdingRatePercent"
        control={control}
        label={t('form.withholdingPercent')}
        type="number"
      />
      {activeTemplateCount > 0 ? (
        <Alert severity="info" variant="outlined" sx={{ py: 0.5 }}>
          {t('form.inheritedUtilitiesCount', { count: activeTemplateCount })}
        </Alert>
      ) : null}
    </FormDialog>
  );
}
