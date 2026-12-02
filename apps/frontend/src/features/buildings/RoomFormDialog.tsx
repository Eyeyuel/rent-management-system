import { Grid, InputAdornment } from '@mui/material';
import { type BuildingRecord, ROOM_STATUSES, type RoomRecord } from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import { type CreateRoomInput, createRoomSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';

type RoomFormInput = z.input<typeof createRoomSchema>;

interface RoomFormDialogProps {
  open: boolean;
  editingRoom: RoomRecord | null;
  buildings: BuildingRecord[];
  defaultBuildingId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RoomFormDialog({
  open,
  editingRoom,
  buildings,
  defaultBuildingId,
  onClose,
  onSaved,
}: RoomFormDialogProps) {
  const { t } = useTranslation(['buildings', 'common']);
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateRoomInput, RoomFormInput>(createRoomSchema, {
    defaultValues: {
      buildingId: defaultBuildingId,
      roomNumber: '',
      floor: 1,
      roomType: 'Standard',
      sizeSqm: '',
      monthlyRate: 15000,
      status: 'VACANT',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      editingRoom
        ? {
            buildingId: editingRoom.buildingId,
            roomNumber: editingRoom.roomNumber,
            floor: editingRoom.floor,
            roomType: editingRoom.roomType,
            sizeSqm: editingRoom.sizeSqm ?? '',
            monthlyRate: fromCents(editingRoom.monthlyRateCents),
            status: editingRoom.status,
            notes: editingRoom.notes ?? '',
          }
        : {
            buildingId: defaultBuildingId || buildings[0]?.id || '',
            roomNumber: '',
            floor: 1,
            roomType: 'Standard',
            sizeSqm: '',
            monthlyRate: 15000,
            status: 'VACANT',
            notes: '',
          },
    );
  }, [buildings, defaultBuildingId, editingRoom, open, reset]);

  const buildingOptions = useMemo(
    () => buildings.map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` })),
    [buildings],
  );

  const statusOptions = useMemo(
    () => ROOM_STATUSES.map((st) => ({ value: st, label: t(`common:status.${st}`) })),
    [t],
  );

  const onSubmit = async (values: CreateRoomInput) => {
    try {
      const normalizedSize = values.sizeSqm ?? null;
      const normalizedNotes = values.notes ?? null;

      if (editingRoom) {
        await buildingsService.updateRoom(editingRoom.id, {
          roomNumber: values.roomNumber,
          floor: values.floor,
          roomType: values.roomType,
          sizeSqm: normalizedSize,
          monthlyRate: values.monthlyRate,
          status: values.status,
          notes: normalizedNotes,
        });
        showToast(t('buildings:toasts.roomUpdated'), 'success');
      } else {
        await buildingsService.createRoom({
          ...values,
          sizeSqm: normalizedSize,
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

  return (
    <FormDialog
      open={open}
      title={
        editingRoom
          ? t('buildings:form.editRoomTitle', { roomNumber: editingRoom.roomNumber })
          : t('buildings:addRoom')
      }
      submitLabel={editingRoom ? t('buildings:form.saveChanges') : t('buildings:form.createRoom')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      {!editingRoom ? (
        <FormSelectField
          name="buildingId"
          control={control}
          label={t('buildings:form.selectBuilding')}
          options={buildingOptions}
          required
        />
      ) : null}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            name="roomNumber"
            control={control}
            label={t('buildings:form.roomNumber')}
            required
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            name="floor"
            control={control}
            label={t('buildings:form.floor')}
            type="number"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField name="roomType" control={control} label={t('buildings:form.roomType')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            name="sizeSqm"
            control={control}
            label={t('buildings:form.sizeSqm')}
            type="number"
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
          <FormTextField
            name="monthlyRate"
            control={control}
            label={t('buildings:form.monthlyRate')}
            type="number"
            required
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormSelectField
            name="status"
            control={control}
            label={t('buildings:form.roomStatus')}
            options={statusOptions}
          />
        </Grid>
      </Grid>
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
