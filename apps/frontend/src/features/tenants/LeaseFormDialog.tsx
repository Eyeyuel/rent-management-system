import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import {
  Alert,
  Box,
  Chip,
  Divider,
  FormControlLabel,
  FormHelperText,
  InputAdornment,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  type AppLanguage,
  type BuildingRecord,
  PAYMENT_METHODS,
  type RoomRecord,
  type TenantRecord,
} from '@rent/shared-types';
import {
  addLeaseMonthsIso,
  buildLeaseInvoiceSchedule,
  formatDualCalendarDate,
  formatFloorShortCode,
} from '@rent/shared-utils';
import { type CreateLeaseInput, createLeaseSchema } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import { useMemo, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormAutocompleteField,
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
import { BankAutocompleteField } from '../finance/BankAutocompleteField.tsx';
import {
  LeaseUtilitiesEditor,
  type LeaseUtilityDraft,
  utilityDraftsToPayloads,
  utilityTemplatesToDrafts,
} from './LeaseUtilitiesEditor.tsx';

type LeaseFormInput = z.input<typeof createLeaseSchema>;

const DURATION_PRESETS = [3, 6, 12, 24] as const;
const PAYMENT_CYCLE_PRESETS = [1, 3, 6, 12] as const;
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
  if (!open) return null;
  return (
    <LeaseFormDialogContent
      key={initialTenant?.id ?? 'new'}
      vacantRooms={vacantRooms}
      tenants={tenants}
      buildings={buildings}
      initialTenant={initialTenant}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function LeaseFormDialogContent({
  vacantRooms,
  tenants,
  buildings = EMPTY_BUILDINGS,
  initialTenant = null,
  onClose,
  onSaved,
}: Omit<LeaseFormDialogProps, 'open'>) {
  const { t, i18n } = useTranslation(['tenants', 'finance', 'common']);
  const language = useAppStore((s) => s.language);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
  const [durationMonthsInput, setDurationMonthsInput] = useState<string>('12');
  const [paymentCycleInput, setPaymentCycleInput] = useState<string>('1');
  const [customUtilityMap, setCustomUtilityMap] = useState<Record<string, LeaseUtilityDraft[]>>({});
  const [{ start, end }] = useState(() => defaultStartAndEnd());
  const [defaultBillingDay] = useState(() => new Date().getDate());

  const mergedTenants = useMemo(() => {
    if (!initialTenant || tenants.some((item) => item.id === initialTenant.id)) {
      return tenants;
    }
    return [initialTenant, ...tenants];
  }, [initialTenant, tenants]);

  const {
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { isSubmitting },
  } = useZodForm<CreateLeaseInput, LeaseFormInput>(createLeaseSchema, {
    defaultValues: {
      roomId: '',
      tenantId: initialTenant?.id ?? '',
      startDate: start,
      endDate: end,
      monthlyRent: undefined,
      deposit: 0,
      billingDay: defaultBillingDay,
      paymentFrequencyMonths: 1,
      vatEnabled: false,
      withholdingRatePercent: 0,
      notes: '',
      markFirstInvoicePaid: false,
      initialPaymentMethod: 'CASH',
      initialBankName: '',
      initialChequeNumber: '',
      initialPaymentReference: '',
      initialDepositDate: '',
    },
  });

  const selectedRoomId = useWatch({ control, name: 'roomId' });
  const selectedTenantId = useWatch({ control, name: 'tenantId' });
  const watchedStartDate = useWatch({ control, name: 'startDate' });
  const watchedEndDate = useWatch({ control, name: 'endDate' });
  const watchedBillingDay = useWatch({ control, name: 'billingDay' });
  const watchedPaymentFrequency = useWatch({ control, name: 'paymentFrequencyMonths' });
  const watchedVatEnabled = useWatch({ control, name: 'vatEnabled' });
  const watchedWithholding = useWatch({ control, name: 'withholdingRatePercent' });
  const watchedMarkFirstPaid = useWatch({ control, name: 'markFirstInvoicePaid' });
  const watchedInitialMethod = useWatch({ control, name: 'initialPaymentMethod' }) ?? 'CASH';
  const watchedInitialDepositDate = useWatch({ control, name: 'initialDepositDate' });

  const selectedRoom = vacantRooms.find((r) => r.id === selectedRoomId) ?? null;
  const selectedTenant = mergedTenants.find((item) => item.id === selectedTenantId) ?? null;
  const selectedBuildingId = selectedRoom?.buildingId ?? '';

  const availableRooms = useMemo(() => {
    const scopeBuildingId = selectedTenant?.buildingId ?? initialTenant?.buildingId ?? null;
    if (!scopeBuildingId) return vacantRooms;
    return vacantRooms.filter((r) => r.buildingId === scopeBuildingId);
  }, [initialTenant?.buildingId, selectedTenant?.buildingId, vacantRooms]);

  const availableTenants = useMemo(() => {
    if (!selectedRoom?.buildingId) return mergedTenants;
    return mergedTenants.filter((item) => item.buildingId === selectedRoom.buildingId);
  }, [mergedTenants, selectedRoom?.buildingId]);

  const utilitiesQuery = useQuery({
    queryKey: queryKeys.buildingUtilities(selectedBuildingId),
    queryFn: () => buildingsService.listUtilities(selectedBuildingId),
    enabled: Boolean(selectedBuildingId),
  });

  const defaultUtilityDrafts = useMemo(
    () => utilityTemplatesToDrafts(utilitiesQuery.data ?? []),
    [utilitiesQuery.data],
  );
  const activeUtilities = selectedBuildingId
    ? (customUtilityMap[selectedBuildingId] ?? defaultUtilityDrafts)
    : [];

  const handleUtilitiesChange = (updater: (prev: LeaseUtilityDraft[]) => LeaseUtilityDraft[]) => {
    if (!selectedBuildingId) return;
    setCustomUtilityMap((prev) => ({
      ...prev,
      [selectedBuildingId]: updater(prev[selectedBuildingId] ?? defaultUtilityDrafts),
    }));
  };

  const formatRoomOptionLabel = (room: RoomRecord) =>
    room.sizeSqm !== null
      ? t('tenants:form.roomOptionWithSizeLabel', {
          buildingCode: room.buildingCode,
          roomNumber: room.roomNumber,
          size: room.sizeSqm,
          rate: formatMoney(room.monthlyRateCents),
        })
      : t('tenants:form.roomOptionLabel', {
          buildingCode: room.buildingCode,
          roomNumber: room.roomNumber,
          rate: formatMoney(room.monthlyRateCents),
        });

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

  const parsedFrequency = Math.min(
    60,
    Math.max(1, Number.parseInt(String(watchedPaymentFrequency ?? 1), 10) || 1),
  );

  const schedulePreview = useMemo(() => {
    if (!selectedRoom || !watchedStartDate || !watchedEndDate) {
      return [];
    }
    const billingDayNum = Math.min(31, Math.max(1, Number(watchedBillingDay) || defaultBillingDay));
    const withholdingBps = Math.round(Math.max(0, Number(watchedWithholding) || 0) * 100);
    return buildLeaseInvoiceSchedule({
      startDate: watchedStartDate,
      endDate: watchedEndDate,
      paymentFrequencyMonths: parsedFrequency,
      billingDay: billingDayNum,
      monthlyRentCents: selectedRoom.monthlyRateCents,
      vatEnabled: Boolean(watchedVatEnabled),
      withholdingRateBps: withholdingBps,
      roomSizeSqm: selectedRoom.sizeSqm ?? null,
      utilities: activeUtilities.map((u) => ({
        name: u.name,
        lineType: u.lineType,
        billingMode: u.billingMode,
        fixedAmountCents: Math.round((Number(u.fixedAmount) || 0) * 100),
        unitRateCents: Math.round((Number(u.unitRate) || 0) * 100),
        isEnabled: u.isEnabled,
      })),
    });
  }, [
    activeUtilities,
    defaultBillingDay,
    parsedFrequency,
    selectedRoom,
    watchedBillingDay,
    watchedEndDate,
    watchedStartDate,
    watchedVatEnabled,
    watchedWithholding,
  ]);

  const scheduleTotalCents = useMemo(
    () => schedulePreview.reduce((sum, inv) => sum + inv.amountCents, 0),
    [schedulePreview],
  );

  const methodOptions = useMemo(
    () => PAYMENT_METHODS.map((m) => ({ value: m, label: t(`common:status.${m}`) })),
    [t],
  );

  const onSubmit = async (values: CreateLeaseInput) => {
    try {
      const resolvedRoom = vacantRooms.find((r) => r.id === values.roomId);
      const initialMethod = values.initialPaymentMethod ?? 'CASH';
      const supportsInitialBank =
        initialMethod === 'BANK_TRANSFER' ||
        initialMethod === 'CHECK' ||
        initialMethod === 'MOBILE_MONEY';
      await tenantsLeasesService.createLease({
        ...values,
        monthlyRent: resolvedRoom ? resolvedRoom.monthlyRateCents / 100 : values.monthlyRent,
        utilities: utilitiesQuery.isSuccess ? utilityDraftsToPayloads(activeUtilities) : undefined,
        initialBankName:
          values.markFirstInvoicePaid && supportsInitialBank
            ? values.initialBankName?.trim() || undefined
            : undefined,
        initialChequeNumber:
          values.markFirstInvoicePaid && initialMethod === 'CHECK'
            ? values.initialChequeNumber?.trim() || undefined
            : undefined,
        initialPaymentReference: values.markFirstInvoicePaid
          ? values.initialPaymentReference?.trim() || undefined
          : undefined,
        initialDepositDate:
          values.markFirstInvoicePaid && initialMethod === 'CHECK'
            ? values.initialDepositDate?.trim() || undefined
            : undefined,
      });
      showToast(t('tenants:toasts.leaseCreated'), 'success');
      setCustomUtilityMap({});
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('tenants:toasts.leaseCreateError'), 'error');
    }
  };

  const formatShortDual = (iso: string) => {
    const dual = formatDualCalendarDate(iso, dualLocale);
    return dual.ec ? `${dual.gc} (${dual.ec})` : iso.slice(0, 10);
  };

  return (
    <FormDialog
      open
      maxWidth="md"
      title={t('tenants:form.createRentalLease')}
      submitLabel={t('tenants:form.createLease')}
      isSubmitting={isSubmitting || utilitiesQuery.isLoading}
      onClose={onClose}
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
          <FormAutocompleteField<RoomRecord, LeaseFormInput>
            name="roomId"
            control={control}
            label={t('tenants:form.vacantRoom')}
            placeholder={t('tenants:form.searchRoomPlaceholder')}
            noOptionsText={t('tenants:form.noVacantRoomsMatch')}
            options={availableRooms}
            getOptionValue={(room) => room.id}
            getOptionLabel={formatRoomOptionLabel}
            getOptionSearchText={(room) =>
              [
                room.roomNumber,
                room.buildingCode,
                room.buildingName,
                room.roomType,
                formatFloorShortCode(room.floor),
                room.sizeSqm !== null ? `${room.sizeSqm} m2` : '',
              ].join(' ')
            }
            renderOption={(_props, room) => (
              <Stack
                direction="row"
                spacing={1}
                sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    {room.buildingCode} · #{room.roomNumber} ({room.roomType})
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {formatFloorShortCode(room.floor)}
                    {room.sizeSqm !== null ? ` · ${room.sizeSqm} m²` : ''}
                  </Typography>
                </Box>
                <Typography
                  variant="body2"
                  color="primary.main"
                  sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                >
                  {formatMoney(room.monthlyRateCents)}
                </Typography>
              </Stack>
            )}
            onValueChange={(id) => {
              const room = vacantRooms.find((r) => r.id === id);
              if (room) {
                setValue('monthlyRent', room.monthlyRateCents / 100);
                const bld = buildings.find((b) => b.id === room.buildingId);
                setValue('vatEnabled', bld?.defaultVatEnabled ?? false);
                setValue('withholdingRatePercent', bld ? bld.defaultWithholdingRateBps / 100 : 0);
                if (selectedTenant && selectedTenant.buildingId !== room.buildingId) {
                  setValue('tenantId', '');
                }
              } else {
                setValue('monthlyRent', undefined);
                setValue('vatEnabled', false);
                setValue('withholdingRatePercent', 0);
              }
            }}
            required
          />

          <FormAutocompleteField<TenantRecord, LeaseFormInput>
            name="tenantId"
            control={control}
            label={t('tenants:form.tenant')}
            placeholder={t('tenants:form.searchTenantPlaceholder')}
            noOptionsText={t('tenants:form.noTenantsMatch')}
            options={availableTenants}
            onValueChange={(id) => {
              const nextTenant = mergedTenants.find((item) => item.id === id);
              if (nextTenant && selectedRoom && selectedRoom.buildingId !== nextTenant.buildingId) {
                setValue('roomId', '');
                setValue('monthlyRent', undefined);
                setValue('vatEnabled', false);
                setValue('withholdingRatePercent', 0);
              }
            }}
            getOptionValue={(item) => item.id}
            getOptionLabel={(item) =>
              item.brandName
                ? `${item.fullName} — ${item.brandName} (${item.phone})`
                : `${item.fullName} (${item.phone})`
            }
            getOptionSearchText={(item) =>
              [
                item.fullName,
                item.amharicName ?? '',
                item.brandName ?? '',
                item.phone,
                item.secondaryPhone ?? '',
                item.tinNumber ?? '',
              ].join(' ')
            }
            renderOption={(_props, item) => (
              <Stack
                direction="row"
                spacing={1}
                sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    {item.fullName}
                    {item.brandName ? ` — ${item.brandName}` : ''}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {item.phone}
                    {item.tinNumber ? ` · TIN ${item.tinNumber}` : ''}
                  </Typography>
                </Box>
                {item.activeLeaseCount > 0 ? (
                  <Chip
                    size="small"
                    color="info"
                    variant="outlined"
                    label={t('tenants:form.activeLeasesBadge', { count: item.activeLeaseCount })}
                    sx={{ flexShrink: 0 }}
                  />
                ) : null}
              </Stack>
            )}
            required
          />
        </Box>

        <Divider />

        <Stack spacing={1.5}>
          <DualCalendarDateField
            name="startDate"
            control={control}
            label={t('tenants:form.startDate')}
            required
            onDateChange={(nextStart) => {
              const parsed = parseISO(nextStart.slice(0, 10));
              if (isValid(parsed)) {
                setValue('billingDay', parsed.getDate(), {
                  shouldValidate: true,
                  shouldDirty: true,
                });
              }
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
                {t('tenants:form.durationPresetsLabel')}
              </Typography>
              {DURATION_PRESETS.map((months) => (
                <Chip
                  key={months}
                  size="small"
                  clickable
                  label={t('tenants:form.durationMonthsChip', { months })}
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
                label={t('tenants:form.customMonthsLabel')}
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
                {t('tenants:form.leaseDurationSummary', {
                  days: leaseSpanDays,
                  ecRange: dualRangeSummary ?? '',
                })}
              </Typography>
            ) : null}
          </Stack>

          <DualCalendarDateField
            name="endDate"
            control={control}
            label={t('tenants:form.endDate')}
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
          <TextField
            fullWidth
            label={t('tenants:form.monthlyRent')}
            placeholder={t('tenants:form.selectRoomForRentPlaceholder')}
            value={selectedRoom ? formatMoney(selectedRoom.monthlyRateCents) : ''}
            helperText={
              selectedRoom
                ? t('tenants:form.monthlyRentLockedHelper')
                : t('tenants:form.selectRoomForRentHelper')
            }
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { readOnly: true, 'aria-readonly': true },
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <LockOutlinedIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              '& .MuiInputBase-root': {
                bgcolor: 'action.hover',
              },
            }}
          />
          <FormTextField
            name="deposit"
            control={control}
            label={t('tenants:form.securityDeposit')}
            type="number"
          />
          <FormTextField
            name="billingDay"
            control={control}
            label={t('tenants:form.billingDayRange')}
            helperText={t('tenants:form.billingDayHelper')}
            type="number"
            slotProps={{ htmlInput: { min: 1, max: 31 } }}
          />
        </Box>

        <Paper variant="outlined" sx={{ p: 1.75 }}>
          <Stack spacing={1}>
            <Stack
              direction="row"
              spacing={0.75}
              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
              useFlexGap
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('tenants:form.paymentCycleLabel')}
              </Typography>
              {PAYMENT_CYCLE_PRESETS.map((months) => (
                <Chip
                  key={months}
                  size="small"
                  clickable
                  label={t('tenants:form.cycleMonthsChip', { months })}
                  color={parsedFrequency === months ? 'primary' : 'default'}
                  variant={parsedFrequency === months ? 'filled' : 'outlined'}
                  onClick={() => {
                    setPaymentCycleInput(String(months));
                    setValue('paymentFrequencyMonths', months, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                  }}
                />
              ))}
              <TextField
                type="number"
                size="small"
                label={t('tenants:form.cycleCustomMonthsLabel')}
                value={paymentCycleInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setPaymentCycleInput(val);
                  const parsed = Number.parseInt(val, 10);
                  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 60) {
                    setValue('paymentFrequencyMonths', parsed, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                  }
                }}
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { min: 1, max: 60 },
                }}
                sx={{ width: 112 }}
              />
            </Stack>
            <FormHelperText sx={{ mt: 0 }}>{t('tenants:form.paymentCycleHelper')}</FormHelperText>
          </Stack>
        </Paper>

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
                  label={t('tenants:form.enableVat15')}
                />
                <FormHelperText sx={{ mt: 0 }}>{t('tenants:form.taxMathNote')}</FormHelperText>
              </Stack>
            )}
          />
          <FormTextField
            name="withholdingRatePercent"
            control={control}
            label={t('tenants:form.withholdingPercent')}
            type="number"
          />
        </Box>

        <FormTextField name="notes" control={control} label={t('tenants:form.notes')} />

        <Divider />

        {selectedRoom ? (
          <LeaseUtilitiesEditor
            items={activeUtilities}
            templates={utilitiesQuery.data ?? []}
            roomSizeSqm={selectedRoom.sizeSqm ?? null}
            onChange={handleUtilitiesChange}
            helperText={t('tenants:form.utilitiesHelper')}
            emptyText={t('tenants:form.emptyUtilitiesHint')}
            loading={utilitiesQuery.isLoading}
            disabled={isSubmitting}
          />
        ) : (
          <Alert severity="info" variant="outlined">
            {t('tenants:form.selectRoomForUtilitiesHint')}
          </Alert>
        )}

        <Divider />

        <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{
              justifyContent: 'space-between',
              alignItems: 'center',
              mb: 1.25,
              flexWrap: 'wrap',
            }}
            useFlexGap
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <ReceiptLongOutlinedIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t('tenants:form.schedulePreviewTitle', { count: schedulePreview.length })}
              </Typography>
            </Stack>
            {schedulePreview.length > 0 ? (
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={t('tenants:form.schedulePreviewTotal', {
                  amount: formatMoney(scheduleTotalCents),
                })}
              />
            ) : null}
          </Stack>

          {schedulePreview.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t('tenants:form.schedulePreviewEmpty')}
            </Typography>
          ) : (
            <TableContainer sx={{ maxHeight: 220 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('tenants:form.schedulePreviewColIndex')}</TableCell>
                    <TableCell>{t('tenants:form.schedulePreviewColCoverage')}</TableCell>
                    <TableCell>{t('tenants:form.schedulePreviewColCycle')}</TableCell>
                    <TableCell>{t('tenants:form.schedulePreviewColDue')}</TableCell>
                    <TableCell align="right">{t('tenants:form.schedulePreviewColTotal')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {schedulePreview.map((inv) => (
                    <TableRow key={`${inv.index}-${inv.periodMonth}`} hover>
                      <TableCell sx={{ fontWeight: 600 }}>{inv.index}</TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {inv.periodStartDate.slice(0, 10)} → {inv.periodEndDate.slice(0, 10)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          variant="outlined"
                          color={inv.cycleMonths < parsedFrequency ? 'warning' : 'default'}
                          label={
                            inv.cycleMonths < parsedFrequency
                              ? t('tenants:form.schedulePreviewRemainderChip', {
                                  months: inv.cycleMonths,
                                })
                              : t('tenants:form.cycleMonthsChip', { months: inv.cycleMonths })
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {formatShortDual(inv.dueDate)}
                        </Typography>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatMoney(inv.amountCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>

        {schedulePreview.length > 0 ? (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1.5}>
              <Controller
                name="markFirstInvoicePaid"
                control={control}
                render={({ field }) => (
                  <Stack spacing={0.25}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={Boolean(field.value)}
                          onChange={(_, checked) => {
                            field.onChange(checked);
                            if (!checked) {
                              clearErrors([
                                'initialBankName',
                                'initialChequeNumber',
                                'initialPaymentReference',
                                'initialDepositDate',
                              ]);
                            } else if (
                              watchedInitialMethod === 'CHECK' &&
                              !watchedInitialDepositDate
                            ) {
                              setValue('initialDepositDate', watchedStartDate || start);
                            }
                          }}
                        />
                      }
                      label={t('tenants:form.moveInPaidSwitch', {
                        amount: formatMoney(schedulePreview[0]!.amountCents),
                      })}
                    />
                    <FormHelperText sx={{ mt: 0 }}>
                      {t('tenants:form.moveInPaidHelper')}
                    </FormHelperText>
                  </Stack>
                )}
              />
              {watchedMarkFirstPaid ? (
                <Stack spacing={2}>
                  <FormSelectField
                    name="initialPaymentMethod"
                    control={control}
                    label={t('tenants:form.initialPaymentMethodLabel')}
                    options={methodOptions}
                    onValueChange={(nextMethod) => {
                      clearErrors([
                        'initialBankName',
                        'initialChequeNumber',
                        'initialPaymentReference',
                        'initialDepositDate',
                      ]);
                      if (nextMethod === 'CHECK' && !watchedInitialDepositDate) {
                        setValue('initialDepositDate', watchedStartDate || start);
                      }
                    }}
                  />
                  {watchedInitialMethod === 'BANK_TRANSFER' ? (
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                        gap: 2,
                      }}
                    >
                      <BankAutocompleteField
                        name="initialBankName"
                        control={control}
                        label={t('finance:form.bankName')}
                        placeholder={t('finance:form.bankPlaceholder')}
                        required
                      />
                      <FormTextField
                        name="initialPaymentReference"
                        control={control}
                        label={t('finance:form.creditTransferRef')}
                        required
                      />
                    </Box>
                  ) : watchedInitialMethod === 'CHECK' ? (
                    <Stack spacing={2}>
                      <BankAutocompleteField
                        name="initialBankName"
                        control={control}
                        label={t('finance:form.bankName')}
                        placeholder={t('finance:form.bankPlaceholder')}
                        required
                      />
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                          gap: 2,
                        }}
                      >
                        <FormTextField
                          name="initialChequeNumber"
                          control={control}
                          label={t('finance:form.chequeNumber')}
                          required
                        />
                        <FormTextField
                          name="initialPaymentReference"
                          control={control}
                          label={t('finance:form.paymentReference')}
                          required
                        />
                      </Box>
                      <DualCalendarDateField
                        name="initialDepositDate"
                        control={control}
                        label={t('finance:form.depositDate')}
                        required
                      />
                    </Stack>
                  ) : watchedInitialMethod === 'MOBILE_MONEY' ? (
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                        gap: 2,
                      }}
                    >
                      <FormTextField
                        name="initialPaymentReference"
                        control={control}
                        label={t('finance:form.mobileTransactionRef')}
                        required
                      />
                      <FormTextField
                        name="initialBankName"
                        control={control}
                        label={t('finance:form.mobileProviderLabel')}
                        placeholder={t('finance:form.mobileProviderPlaceholder')}
                        required
                      />
                    </Box>
                  ) : (
                    <FormTextField
                      name="initialPaymentReference"
                      control={control}
                      label={t('tenants:form.initialPaymentRefLabel')}
                      required
                    />
                  )}
                </Stack>
              ) : null}
            </Stack>
          </Paper>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
