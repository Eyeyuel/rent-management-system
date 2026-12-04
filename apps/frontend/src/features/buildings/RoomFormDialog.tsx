import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import {
  Alert,
  Box,
  Button,
  Chip,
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
  CREATABLE_ROOM_STATUSES,
  ROOM_STATUSES,
  ROOM_TYPES,
  type BuildingRecord,
  type RoomPricingMode,
  type RoomRecord,
  type RoomType,
} from '@rent/shared-types';
import {
  MAX_ROOM_UNIT_NUMBER,
  MIN_BASEMENT_FLOOR,
  MIN_ROOM_UNIT_NUMBER,
  formatFloorDisplayName,
  formatFloorPrefix,
  formatRoomNumber,
  fromCents,
  parseRoomNumber,
  suggestNextRoomUnit,
  toCents,
} from '@rent/shared-utils';
import { createRoomSchema, editRoomFormSchema } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';

type RoomFormValues = z.output<typeof editRoomFormSchema>;
type RoomFormInput = z.input<typeof editRoomFormSchema>;

interface RoomFormDialogProps {
  open: boolean;
  editingRoom: RoomRecord | null;
  buildings: BuildingRecord[];
  defaultBuildingId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function parseIntegerInput(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

function parsePositiveNumber(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function isStandardRoomType(value: string): value is RoomType {
  return (ROOM_TYPES as readonly string[]).includes(value);
}

export function RoomFormDialog({
  open,
  editingRoom,
  buildings,
  defaultBuildingId,
  onClose,
  onSaved,
}: RoomFormDialogProps) {
  if (!open) return null;
  return (
    <RoomFormDialogContent
      key={editingRoom ? `edit:${editingRoom.id}` : `create:${defaultBuildingId}`}
      editingRoom={editingRoom}
      buildings={buildings}
      defaultBuildingId={defaultBuildingId}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function RoomFormDialogContent({
  editingRoom,
  buildings,
  defaultBuildingId,
  onClose,
  onSaved,
}: Omit<RoomFormDialogProps, 'open'>) {
  const { t, i18n } = useTranslation(['buildings', 'common']);
  const { showToast } = useToast();
  const formatMoney = useFormatMoney();
  const localeCode = i18n.language === 'am' ? 'am' : i18n.language === 'ti' ? 'ti' : 'en';

  const effectiveBuildingId = editingRoom
    ? editingRoom.buildingId
    : defaultBuildingId || buildings[0]?.id || '';
  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === effectiveBuildingId) ?? buildings[0],
    [buildings, effectiveBuildingId],
  );
  const maxBuildingFloor = selectedBuilding?.totalFloors ?? 100;

  const initialFloor = editingRoom
    ? editingRoom.floor
    : selectedBuilding && selectedBuilding.totalFloors === 0
      ? 0
      : 1;
  const parsedEditRoom = editingRoom ? parseRoomNumber(editingRoom.roomNumber) : null;
  const isStandardizedEdit = Boolean(
    editingRoom && parsedEditRoom && parsedEditRoom.floor === editingRoom.floor,
  );
  const legacyRoomCode = editingRoom && !isStandardizedEdit ? editingRoom.roomNumber : null;
  const legacyRoomType =
    editingRoom && !isStandardRoomType(editingRoom.roomType) ? editingRoom.roomType : null;
  const isOccupiedEdit = Boolean(editingRoom && editingRoom.status === 'OCCUPIED');

  const formSchema = (editingRoom ? editRoomFormSchema : createRoomSchema) as unknown as z.ZodType<
    RoomFormValues,
    RoomFormInput
  >;

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useZodForm<RoomFormValues, RoomFormInput>(formSchema, {
    defaultValues: editingRoom
      ? {
          buildingId: editingRoom.buildingId,
          roomNumber: isStandardizedEdit && parsedEditRoom ? parsedEditRoom.normalized : '',
          floor: editingRoom.floor,
          roomType: isStandardRoomType(editingRoom.roomType)
            ? editingRoom.roomType
            : ('' as RoomType),
          sizeSqm: editingRoom.sizeSqm ?? '',
          monthlyRate: fromCents(editingRoom.monthlyRateCents),
          status: editingRoom.status,
          notes: editingRoom.notes ?? '',
        }
      : {
          buildingId: effectiveBuildingId,
          roomNumber: formatRoomNumber(initialFloor, 1),
          floor: initialFloor,
          roomType: 'Office',
          sizeSqm: '',
          monthlyRate: 15000,
          status: 'VACANT',
          notes: '',
        },
  });

  const [customUnit, setCustomUnit] = useState<{
    buildingId: string;
    floor: number;
    value: string;
  } | null>(null);
  const [pricingMode, setPricingMode] = useState<RoomPricingMode>('FIXED');
  const [pricePerSqmInput, setPricePerSqmInput] = useState<string>('');

  const watchedFloor = useWatch({ control, name: 'floor' });
  const watchedSizeSqm = useWatch({ control, name: 'sizeSqm' });
  const watchedMonthlyRate = useWatch({ control, name: 'monthlyRate' });

  const buildingRoomsQuery = useQuery({
    queryKey: [...queryKeys.rooms(effectiveBuildingId, ''), 'room-numbering'],
    queryFn: () => buildingsService.listAllBuildingRooms(effectiveBuildingId),
    enabled: Boolean(effectiveBuildingId),
  });

  const isCheckingRooms = Boolean(effectiveBuildingId) && buildingRoomsQuery.isLoading;
  const roomsLoadError = buildingRoomsQuery.isError;

  const otherRooms = useMemo(
    () => (buildingRoomsQuery.data ?? []).filter((room) => room.id !== editingRoom?.id),
    [buildingRoomsQuery.data, editingRoom?.id],
  );

  const existingRoomNumbersOnBuilding = useMemo(
    () => new Set(otherRooms.map((room) => room.roomNumber.trim().toUpperCase())),
    [otherRooms],
  );

  const parsedFloor = parseIntegerInput(watchedFloor);
  const floorAboveMax = parsedFloor !== null && parsedFloor > maxBuildingFloor;
  const floorBelowMin = parsedFloor !== null && parsedFloor < MIN_BASEMENT_FLOOR;
  const floorInRange = parsedFloor !== null && !floorAboveMax && !floorBelowMin;

  const roomsOnSelectedFloor = useMemo(() => {
    if (!floorInRange || parsedFloor === null) return [];
    return otherRooms
      .filter((room) => room.floor === parsedFloor)
      .sort((a, b) => {
        const unitA = parseRoomNumber(a.roomNumber)?.unitNumber ?? Number.MAX_SAFE_INTEGER;
        const unitB = parseRoomNumber(b.roomNumber)?.unitNumber ?? Number.MAX_SAFE_INTEGER;
        if (unitA !== unitB) return unitA - unitB;
        return a.roomNumber.localeCompare(b.roomNumber);
      });
  }, [floorInRange, otherRooms, parsedFloor]);

  const existingCountOnFloor = roomsOnSelectedFloor.length;

  const nextAvailableOnFloor = useMemo(() => {
    if (!floorInRange || parsedFloor === null) return null;
    return suggestNextRoomUnit(
      parsedFloor,
      otherRooms.map((room) => room.roomNumber),
    );
  }, [floorInRange, otherRooms, parsedFloor]);

  const nextSuggestedRoomId =
    floorInRange && parsedFloor !== null && nextAvailableOnFloor !== null
      ? formatRoomNumber(parsedFloor, nextAvailableOnFloor)
      : null;

  const unitInput = useMemo(() => {
    if (
      customUnit &&
      parsedFloor !== null &&
      customUnit.buildingId === effectiveBuildingId &&
      customUnit.floor === parsedFloor
    ) {
      return customUnit.value;
    }
    if (
      isStandardizedEdit &&
      parsedEditRoom &&
      editingRoom &&
      effectiveBuildingId === editingRoom.buildingId &&
      parsedFloor === editingRoom.floor
    ) {
      return String(parsedEditRoom.unitNumber).padStart(2, '0');
    }
    if (nextAvailableOnFloor !== null) {
      return String(nextAvailableOnFloor).padStart(2, '0');
    }
    return '';
  }, [
    customUnit,
    editingRoom,
    effectiveBuildingId,
    isStandardizedEdit,
    nextAvailableOnFloor,
    parsedEditRoom,
    parsedFloor,
  ]);

  const parsedUnit = parseIntegerInput(unitInput);
  const isUnitValid =
    parsedUnit !== null && parsedUnit >= MIN_ROOM_UNIT_NUMBER && parsedUnit <= MAX_ROOM_UNIT_NUMBER;

  const previewRoomId =
    floorInRange && parsedFloor !== null && isUnitValid
      ? formatRoomNumber(parsedFloor, parsedUnit)
      : null;

  useEffect(() => {
    setValue('roomNumber', previewRoomId ?? '', { shouldValidate: true });
  }, [previewRoomId, setValue]);

  const numericSize = parsePositiveNumber(watchedSizeSqm);
  const numericPricePerSqm = parsePositiveNumber(pricePerSqmInput);
  const numericMonthlyRate = parsePositiveNumber(watchedMonthlyRate);
  const calculatedMonthlyRate =
    numericSize !== null && numericPricePerSqm !== null
      ? Math.round(numericSize * numericPricePerSqm * 100) / 100
      : null;
  const pricingInvalid = pricingMode === 'PER_SQM' && calculatedMonthlyRate === null;

  useEffect(() => {
    if (pricingMode === 'PER_SQM' && calculatedMonthlyRate !== null) {
      setValue('monthlyRate', calculatedMonthlyRate, { shouldValidate: true });
    }
  }, [calculatedMonthlyRate, pricingMode, setValue]);

  const floorPrefix = floorInRange && parsedFloor !== null ? formatFloorPrefix(parsedFloor) : '—';
  const floorDisplayName =
    parsedFloor !== null ? formatFloorDisplayName(parsedFloor, localeCode) : '';

  const isFloorFull = floorInRange && nextAvailableOnFloor === null;
  const isDuplicateRoom = Boolean(
    previewRoomId && existingRoomNumbersOnBuilding.has(previewRoomId),
  );

  const floorHelperMessage = floorAboveMax
    ? t('buildings:form.floorExceedsMax', { max: maxBuildingFloor })
    : floorBelowMin
      ? t('buildings:form.floorMinError')
      : parsedFloor !== null
        ? t('buildings:form.floorHelper', { label: floorDisplayName, max: maxBuildingFloor })
        : '';

  const unitErrorMessage =
    isDuplicateRoom && previewRoomId
      ? t('buildings:form.duplicateRoomWarning', { roomNumber: previewRoomId })
      : isFloorFull
        ? t('buildings:form.floorFullWarning')
        : unitInput !== '' && !isUnitValid
          ? t('buildings:form.unitNumberHelper')
          : '';

  const handleUnitChange = (raw: string) => {
    if (!floorInRange || parsedFloor === null || !effectiveBuildingId) {
      return;
    }
    setCustomUnit({
      buildingId: effectiveBuildingId,
      floor: parsedFloor,
      value: raw,
    });
  };

  const handleUnitBlur = () => {
    if (
      customUnit &&
      parsedUnit !== null &&
      isUnitValid &&
      parsedFloor !== null &&
      effectiveBuildingId
    ) {
      setCustomUnit({
        buildingId: effectiveBuildingId,
        floor: parsedFloor,
        value: String(parsedUnit).padStart(2, '0'),
      });
    }
  };

  const handlePricingModeChange = (_event: unknown, nextMode: RoomPricingMode | null) => {
    if (!nextMode || nextMode === pricingMode) {
      return;
    }
    if (
      nextMode === 'PER_SQM' &&
      pricePerSqmInput.trim() === '' &&
      numericSize !== null &&
      numericMonthlyRate !== null
    ) {
      setPricePerSqmInput(String(Math.round((numericMonthlyRate / numericSize) * 100) / 100));
    }
    setPricingMode(nextMode);
  };

  const roomTypeOptions = useMemo(
    () =>
      ROOM_TYPES.map((roomType) => ({
        value: roomType,
        label: t(`buildings:roomTypes.${roomType}`),
      })),
    [t],
  );

  const statusOptions = useMemo(() => {
    const allowedStatuses = isOccupiedEdit ? ROOM_STATUSES : CREATABLE_ROOM_STATUSES;
    return allowedStatuses.map((st) => ({ value: st, label: t(`common:status.${st}`) }));
  }, [isOccupiedEdit, t]);

  const sizeFormatter = useMemo(
    () => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }),
    [],
  );

  const onSubmit = async (values: RoomFormValues) => {
    if (
      !effectiveBuildingId ||
      isCheckingRooms ||
      roomsLoadError ||
      !floorInRange ||
      isDuplicateRoom ||
      isFloorFull ||
      !previewRoomId ||
      pricingInvalid
    ) {
      return;
    }

    try {
      const normalizedSize =
        pricingMode === 'PER_SQM' && numericSize !== null ? numericSize : (values.sizeSqm ?? null);
      const normalizedMonthlyRate =
        pricingMode === 'PER_SQM' && calculatedMonthlyRate !== null
          ? calculatedMonthlyRate
          : values.monthlyRate;
      const normalizedNotes = values.notes ?? null;

      if (editingRoom) {
        await buildingsService.updateRoom(editingRoom.id, {
          roomNumber: previewRoomId,
          floor: values.floor,
          roomType: values.roomType,
          sizeSqm: normalizedSize,
          monthlyRate: normalizedMonthlyRate,
          ...(isOccupiedEdit ? {} : { status: values.status }),
          notes: normalizedNotes,
        });
        showToast(t('buildings:toasts.roomUpdated'), 'success');
      } else {
        await buildingsService.createRoom({
          buildingId: effectiveBuildingId,
          roomNumber: previewRoomId,
          floor: values.floor,
          roomType: values.roomType,
          sizeSqm: normalizedSize,
          monthlyRate: normalizedMonthlyRate,
          status: values.status as 'VACANT' | 'MAINTENANCE',
          notes: normalizedNotes,
        });
        showToast(t('buildings:toasts.roomAdded'), 'success');
      }
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('buildings:toasts.roomSaveError'), 'error');
    }
  };

  const handleUseNextAvailable = () => {
    if (
      !floorInRange ||
      parsedFloor === null ||
      !effectiveBuildingId ||
      nextAvailableOnFloor === null
    ) {
      return;
    }
    setCustomUnit({
      buildingId: effectiveBuildingId,
      floor: parsedFloor,
      value: String(nextAvailableOnFloor).padStart(2, '0'),
    });
  };

  const submitBlocked =
    !effectiveBuildingId ||
    isCheckingRooms ||
    roomsLoadError ||
    !floorInRange ||
    !isUnitValid ||
    isDuplicateRoom ||
    isFloorFull ||
    pricingInvalid;

  const MAX_VISIBLE_TAKEN_CHIPS = 12;
  const visibleTakenRooms = roomsOnSelectedFloor.slice(0, MAX_VISIBLE_TAKEN_CHIPS);
  const overflowTakenCount = roomsOnSelectedFloor.length - visibleTakenRooms.length;

  const fixedRatePerSqmHelper =
    pricingMode === 'FIXED' && numericSize !== null && numericMonthlyRate !== null
      ? t('buildings:form.ratePerSqmHint', {
          rate: formatMoney(toCents(numericMonthlyRate / numericSize)),
        })
      : undefined;

  return (
    <FormDialog
      open
      title={
        editingRoom
          ? t('buildings:form.editRoomTitle', { roomNumber: editingRoom.roomNumber })
          : t('buildings:addRoom')
      }
      submitLabel={editingRoom ? t('buildings:form.saveChanges') : t('buildings:form.createRoom')}
      isSubmitting={isSubmitting}
      submitDisabled={submitBlocked}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <Paper
        variant="outlined"
        sx={{
          px: 2,
          py: 1.25,
          borderRadius: 2,
          bgcolor: 'action.hover',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1.5,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <ApartmentOutlinedIcon color="primary" fontSize="small" />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('buildings:form.activeBuildingLabel')}
            </Typography>
            <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
              {selectedBuilding
                ? `${selectedBuilding.code} — ${selectedBuilding.name}`
                : effectiveBuildingId}
            </Typography>
          </Box>
        </Stack>
        <Chip
          size="small"
          variant="outlined"
          label={t('buildings:form.activeBuildingFloors', { max: maxBuildingFloor })}
        />
      </Paper>

      {legacyRoomCode ? (
        <Alert severity="info" variant="outlined">
          {t('buildings:form.legacyRoomHint', { previous: legacyRoomCode })}
        </Alert>
      ) : null}

      {legacyRoomType ? (
        <Alert severity="info" variant="outlined">
          {t('buildings:form.legacyRoomTypeHint', { previous: legacyRoomType })}
        </Alert>
      ) : null}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            name="floor"
            control={control}
            label={t('buildings:form.floor')}
            type="number"
            error={floorAboveMax || floorBelowMin}
            helperText={floorHelperMessage}
            slotProps={{
              htmlInput: { min: MIN_BASEMENT_FLOOR, max: maxBuildingFloor, step: 1 },
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            size="small"
            type="number"
            required
            disabled={isCheckingRooms || roomsLoadError || !floorInRange || isFloorFull}
            label={t('buildings:form.unitNumber')}
            value={unitInput}
            error={Boolean(unitErrorMessage)}
            helperText={unitErrorMessage || t('buildings:form.unitNumberHelper')}
            onChange={(event) => handleUnitChange(event.target.value)}
            onBlur={handleUnitBlur}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: MIN_ROOM_UNIT_NUMBER, max: MAX_ROOM_UNIT_NUMBER, step: 1 },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Typography
                      component="span"
                      variant="body2"
                      sx={{ fontWeight: 700, fontFamily: 'monospace' }}
                    >
                      {floorPrefix}
                    </Typography>
                  </InputAdornment>
                ),
              },
            }}
          />
        </Grid>
      </Grid>

      {roomsLoadError ? (
        <Alert
          severity="error"
          variant="outlined"
          action={
            <Button color="inherit" size="small" onClick={() => void buildingRoomsQuery.refetch()}>
              {t('common:actions.retry')}
            </Button>
          }
        >
          {t('buildings:form.roomsLoadError')}
        </Alert>
      ) : null}

      {!isCheckingRooms && !roomsLoadError && isDuplicateRoom && previewRoomId ? (
        <Alert
          severity="error"
          variant="outlined"
          action={
            nextSuggestedRoomId ? (
              <Button color="inherit" size="small" onClick={handleUseNextAvailable}>
                {t('buildings:form.useNextAvailableAction', { roomNumber: nextSuggestedRoomId })}
              </Button>
            ) : undefined
          }
        >
          {t('buildings:form.duplicateRoomWarning', { roomNumber: previewRoomId })}
        </Alert>
      ) : null}

      <Paper
        variant="outlined"
        sx={{
          px: 2,
          py: 1.25,
          borderRadius: 2,
          bgcolor: 'action.hover',
          borderColor:
            !isCheckingRooms && (isDuplicateRoom || isFloorFull || !floorInRange)
              ? 'error.main'
              : undefined,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('buildings:form.roomIdPreviewLabel')}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {isCheckingRooms
                ? t('buildings:form.checkingExistingRooms')
                : floorInRange
                  ? `${floorDisplayName} • ${
                      existingCountOnFloor === 0
                        ? t('buildings:form.noRoomsOnFloorYet')
                        : t('buildings:form.existingOnFloor', { count: existingCountOnFloor })
                    }`
                  : floorHelperMessage}
            </Typography>
          </Box>
          <Chip
            color={
              isCheckingRooms
                ? 'default'
                : isDuplicateRoom || isFloorFull || !floorInRange
                  ? 'error'
                  : previewRoomId
                    ? 'primary'
                    : 'default'
            }
            label={
              isCheckingRooms
                ? '…'
                : isDuplicateRoom && previewRoomId
                  ? t('buildings:form.roomIdTakenChip', { roomNumber: previewRoomId })
                  : (previewRoomId ?? '—')
            }
            sx={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '0.95rem' }}
          />
        </Box>

        {floorInRange && !isCheckingRooms && roomsOnSelectedFloor.length > 0 ? (
          <Stack
            direction="row"
            spacing={0.75}
            useFlexGap
            sx={{
              flexWrap: 'wrap',
              alignItems: 'center',
              borderTop: 1,
              borderColor: 'divider',
              pt: 1,
              mt: 1,
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ mr: 0.25 }}>
              {t('buildings:form.takenOnFloorLabel')}
            </Typography>
            {visibleTakenRooms.map((room) => {
              const normalizedTaken = room.roomNumber.trim().toUpperCase();
              const isCollision = normalizedTaken === previewRoomId;
              return (
                <Chip
                  key={room.id}
                  size="small"
                  variant={isCollision ? 'filled' : 'outlined'}
                  color={isCollision ? 'error' : 'default'}
                  label={normalizedTaken}
                  sx={{ fontFamily: 'monospace', fontWeight: isCollision ? 700 : 500, height: 22 }}
                />
              );
            })}
            {overflowTakenCount > 0 ? (
              <Chip
                size="small"
                variant="outlined"
                label={t('buildings:form.moreRoomsCount', { count: overflowTakenCount })}
                sx={{ height: 22 }}
              />
            ) : null}
          </Stack>
        ) : null}
      </Paper>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormSelectField
            name="roomType"
            control={control}
            label={t('buildings:form.roomType')}
            options={roomTypeOptions}
            required
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormSelectField
            name="status"
            control={control}
            label={t('buildings:form.roomStatus')}
            options={statusOptions}
            disabled={isOccupiedEdit}
            helperText={isOccupiedEdit ? t('buildings:form.occupiedLockedHelper') : undefined}
          />
        </Grid>
      </Grid>

      <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2 }}>
        <Stack spacing={1.75}>
          <Stack spacing={0.75}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {t('buildings:form.pricingModeLabel')}
            </Typography>
            <ToggleButtonGroup
              size="small"
              color="primary"
              exclusive
              fullWidth
              aria-label={t('buildings:form.pricingModeLabel')}
              value={pricingMode}
              onChange={handlePricingModeChange}
            >
              <ToggleButton value="FIXED">{t('buildings:form.pricingFixed')}</ToggleButton>
              <ToggleButton value="PER_SQM">{t('buildings:form.pricingPerSqm')}</ToggleButton>
            </ToggleButtonGroup>
          </Stack>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <FormTextField
                name="sizeSqm"
                control={control}
                label={t('buildings:form.sizeSqm')}
                type="number"
                required={pricingMode === 'PER_SQM'}
                error={
                  pricingMode === 'PER_SQM' &&
                  watchedSizeSqm !== '' &&
                  watchedSizeSqm !== null &&
                  watchedSizeSqm !== undefined &&
                  numericSize === null
                }
                slotProps={{
                  htmlInput: { min: 0.5, step: '0.5' },
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">{t('buildings:sqmUnit')}</InputAdornment>
                    ),
                  },
                }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              {pricingMode === 'FIXED' ? (
                <FormTextField
                  name="monthlyRate"
                  control={control}
                  label={t('buildings:form.monthlyRate')}
                  type="number"
                  required
                  helperText={fixedRatePerSqmHelper}
                  slotProps={{
                    htmlInput: { min: 0.01, step: 'any' },
                  }}
                />
              ) : (
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  required
                  label={t('buildings:form.pricePerSqm')}
                  value={pricePerSqmInput}
                  error={pricePerSqmInput !== '' && numericPricePerSqm === null}
                  onChange={(event) => setPricePerSqmInput(event.target.value)}
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { min: 0.01, step: 'any' },
                  }}
                />
              )}
            </Grid>
          </Grid>

          {pricingMode === 'PER_SQM' ? (
            <Paper
              variant="outlined"
              sx={{
                px: 2,
                py: 1.25,
                borderRadius: 1.5,
                bgcolor: 'action.hover',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 1.5,
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {t('buildings:form.calculatedMonthlyRate')}
                </Typography>
                <Typography
                  variant="caption"
                  color={calculatedMonthlyRate !== null ? 'text.secondary' : 'warning.main'}
                >
                  {calculatedMonthlyRate !== null &&
                  numericSize !== null &&
                  numericPricePerSqm !== null
                    ? t('buildings:form.pricingFormulaSummary', {
                        size: sizeFormatter.format(numericSize),
                        rate: formatMoney(toCents(numericPricePerSqm)),
                      })
                    : t('buildings:form.perSqmValidationHint')}
                </Typography>
              </Box>
              <Typography
                variant="subtitle1"
                color={calculatedMonthlyRate !== null ? 'primary.main' : 'text.disabled'}
                sx={{ fontWeight: 700, fontFamily: 'monospace' }}
              >
                {calculatedMonthlyRate !== null ? formatMoney(toCents(calculatedMonthlyRate)) : '—'}
              </Typography>
            </Paper>
          ) : null}
        </Stack>
      </Paper>

      <FormTextField
        name="notes"
        control={control}
        label={t('buildings:form.roomDescription')}
        placeholder={t('buildings:form.roomDescriptionPlaceholder')}
        helperText={t('buildings:form.roomDescriptionHelper')}
        multiline
        minRows={3}
      />
    </FormDialog>
  );
}
