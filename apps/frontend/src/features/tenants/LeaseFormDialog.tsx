import {
  Box,
  Chip,
  Divider,
  FormControlLabel,
  FormHelperText,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type { BuildingRecord, RoomRecord, TenantRecord } from '@rent/shared-types';
import { addLeaseMonthsIso, formatDualCalendarDate } from '@rent/shared-utils';
import { type CreateLeaseInput, createLeaseSchema } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormDialog,
  FormSelectField,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import {
  LeaseUtilitiesEditor,
  type LeaseUtilityDraft,
  utilityDraftsToPayloads,
  utilityTemplatesToDrafts,
} from './LeaseUtilitiesEditor.tsx';

type LeaseFormInput = z.input<typeof createLeaseSchema>;

const DURATION_PRESETS = [3, 6, 12, 24] as const;
const EMPTY_BUILDINGS: BuildingRecord[] = [];

interface LeaseFormDialogProps {
  open: boolean;
  vacantRooms: RoomRecord[];
  tenants: TenantRecord[];
  buildings?: BuildingRecord[];
  initialTenant?: TenantRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function defaultStartAndEnd() {
  const start = new Date().toISOString().slice(0, 10);
  const end =
    addLeaseMonthsIso(start, 12) ||
    new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
  return { start, end };
}

export function LeaseFormDialog({
  open,
  vacantRooms,
  tenants,
  buildings = EMPTY_BUILDINGS,
  initialTenant = null,
  onClose,
  onSaved,
}: LeaseFormDialogProps) {
  const { t } = useTranslation('tenants');
  const language = useAppStore((s) => s.language);
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
  const [durationMonthsInput, setDurationMonthsInput] = useState<string>('12');
  const [customUtilityMap, setCustomUtilityMap] = useState<Record<string, LeaseUtilityDraft[]>>({});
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
      notes: '',
    },
  });

  const selectedRoomId = useWatch({ control, name: 'roomId' });
  const watchedStartDate = useWatch({ control, name: 'startDate' });
  const watchedEndDate = useWatch({ control, name: 'endDate' });
  const selectedRoom = vacantRooms.find((r) => r.id === selectedRoomId) ?? vacantRooms[0];
  const selectedBuildingId = selectedRoom?.buildingId ?? '';

  const utilitiesQuery = useQuery({
    queryKey: queryKeys.buildingUtilities(selectedBuildingId),
    queryFn: () => buildingsService.listUtilities(selectedBuildingId),
    enabled: open && Boolean(selectedBuildingId),
  });

  const mergedTenants = useMemo(() => {
    if (!initialTenant || tenants.some((item) => item.id === initialTenant.id)) {
      return tenants;
    }
    return [initialTenant, ...tenants];
  }, [initialTenant, tenants]);

  useEffect(() => {
    if (!open) return;
    const firstRoom = vacantRooms[0];
    const initialBuilding = buildings.find((b) => b.id === firstRoom?.buildingId);
    const preferredTenant =
      (initialTenant ? mergedTenants.find((item) => item.id === initialTenant.id) : undefined) ??
      mergedTenants[0];
    const dates = defaultStartAndEnd();
    setDurationMonthsInput('12');
    reset({
      roomId: firstRoom?.id ?? '',
      tenantId: preferredTenant?.id ?? '',
      startDate: dates.start,
      endDate: dates.end,
      monthlyRent: firstRoom ? firstRoom.monthlyRateCents / 100 : '',
      deposit: 0,
      billingDay: 1,
      vatEnabled: initialBuilding?.defaultVatEnabled ?? false,
      withholdingRatePercent: initialBuilding ? initialBuilding.defaultWithholdingRateBps / 100 : 0,
      notes: '',
    });
  }, [buildings, initialTenant, mergedTenants, open, reset, vacantRooms]);

  const defaultUtilityDrafts = useMemo(
    () => utilityTemplatesToDrafts(utilitiesQuery.data ?? []),
    [utilitiesQuery.data],
  );
  const activeUtilities = customUtilityMap[selectedBuildingId] ?? defaultUtilityDrafts;

  const handleUtilitiesChange = (updater: (prev: LeaseUtilityDraft[]) => LeaseUtilityDraft[]) => {
    if (!selectedBuildingId) return;
    setCustomUtilityMap((prev) => ({
      ...prev,
      [selectedBuildingId]: updater(prev[selectedBuildingId] ?? defaultUtilityDrafts),
    }));
  };

  const handleCloseDialog = () => {
    setCustomUtilityMap({});
    onClose();
  };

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
    () =>
      mergedTenants.map((item) => ({
        value: item.id,
        label: item.brandName
          ? `${item.fullName} — ${item.brandName} (${item.phone})`
          : `${item.fullName} (${item.phone})`,
      })),
    [mergedTenants],
  );

  const applyDurationMonths = (months: number, baseStartDate = watchedStartDate) => {
    if (!Number.isFinite(months) || months < 1 || months > 120 || !baseStartDate) {
      return;
    }
    const nextEnd = addLeaseMonthsIso(baseStartDate, months);
    if (nextEnd) {
      setValue('endDate', nextEnd, { shouldValidate: true, shouldDirty: true });
    }
  };

  const leaseSpanDays = useMemo(() => {
    if (!watchedStartDate || !watchedEndDate) return null;
    const s = parseISO(watchedStartDate.slice(0, 10));
    const e = parseISO(watchedEndDate.slice(0, 10));
    if (!isValid(s) || !isValid(e)) return null;
    return differenceInCalendarDays(e, s);
  }, [watchedEndDate, watchedStartDate]);

  const dualRangeSummary = useMemo(() => {
    if (!watchedStartDate || !watchedEndDate) return null;
    const s = formatDualCalendarDate(watchedStartDate, language);
    const e = formatDualCalendarDate(watchedEndDate, language);
    if (!s.ec || !e.ec) return null;
    return `${s.ec} → ${e.ec}`;
  }, [language, watchedEndDate, watchedStartDate]);

  const onSubmit = async (values: CreateLeaseInput) => {
    try {
      await tenantsLeasesService.createLease({
        ...values,
        utilities: utilitiesQuery.isSuccess ? utilityDraftsToPayloads(activeUtilities) : undefined,
      });
      showToast(t('toasts.leaseCreated'), 'success');
      setCustomUtilityMap({});
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.leaseCreateError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      maxWidth="md"
      title={t('form.createRentalLease')}
      submitLabel={t('form.createLease')}
      isSubmitting={isSubmitting || utilitiesQuery.isLoading}
      onClose={handleCloseDialog}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <Stack spacing={2.5}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            gap: 2,
            '& > *': { minWidth: 0 },
          }}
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
        </Box>

        <Divider />

        <Stack spacing={1.5}>
          <DualCalendarDateField
            name="startDate"
            control={control}
            label={t('form.startDate')}
            required
            onDateChange={(nextStart) => {
              const months = Number.parseInt(durationMonthsInput, 10);
              if (Number.isInteger(months) && months >= 1 && months <= 120) {
                applyDurationMonths(months, nextStart);
              }
            }}
          />

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.25}
            sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', flexWrap: 'wrap' }}
            useFlexGap
          >
            <Stack
              direction="row"
              spacing={0.75}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
              useFlexGap
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('form.durationPresetsLabel')}
              </Typography>
              {DURATION_PRESETS.map((months) => (
                <Chip
                  key={months}
                  size="small"
                  clickable
                  label={t('form.durationMonthsChip', { months })}
                  color={durationMonthsInput === String(months) ? 'primary' : 'default'}
                  variant={durationMonthsInput === String(months) ? 'filled' : 'outlined'}
                  onClick={() => {
                    setDurationMonthsInput(String(months));
                    applyDurationMonths(months);
                  }}
                />
              ))}
              <TextField
                type="number"
                size="small"
                label={t('form.customMonthsLabel')}
                value={durationMonthsInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setDurationMonthsInput(val);
                  const parsed = Number.parseInt(val, 10);
                  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 120) {
                    applyDurationMonths(parsed);
                  }
                }}
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { min: 1, max: 120 },
                }}
                sx={{ width: 96 }}
              />
            </Stack>

            {leaseSpanDays !== null && leaseSpanDays > 0 ? (
              <Typography variant="caption" color="text.secondary">
                {t('form.leaseDurationSummary', {
                  days: leaseSpanDays,
                  ecRange: dualRangeSummary ?? '',
                })}
              </Typography>
            ) : null}
          </Stack>

          <DualCalendarDateField
            name="endDate"
            control={control}
            label={t('form.endDate')}
            required
            onDateChange={() => setDurationMonthsInput('')}
          />
        </Stack>

        <Divider />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
            gap: 2,
          }}
        >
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
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1.3fr 0.7fr' },
            gap: 2,
            alignItems: 'start',
          }}
        >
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
        </Box>

        <FormTextField name="notes" control={control} label={t('form.notes')} />

        <Divider />

        <LeaseUtilitiesEditor
          items={activeUtilities}
          templates={utilitiesQuery.data ?? []}
          onChange={handleUtilitiesChange}
          helperText={t('form.utilitiesHelper')}
          emptyText={t('form.emptyUtilitiesHint')}
          meterReadingLabel={t('form.initialMeterReading')}
          loading={utilitiesQuery.isLoading}
          disabled={isSubmitting}
        />
      </Stack>
    </FormDialog>
  );
}
