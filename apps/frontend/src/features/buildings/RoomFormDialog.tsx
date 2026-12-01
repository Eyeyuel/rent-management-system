import { type BuildingRecord, ROOM_STATUSES, type RoomRecord } from '@rent/shared-types';
import { fromCents } from '@rent/shared-utils';
import { type CreateRoomInput, createRoomSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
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
      monthlyRate: 15000,
      status: 'VACANT',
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
            monthlyRate: fromCents(editingRoom.monthlyRateCents),
            status: editingRoom.status,
          }
        : {
            buildingId: defaultBuildingId || buildings[0]?.id || '',
            roomNumber: '',
            floor: 1,
            roomType: 'Standard',
            monthlyRate: 15000,
            status: 'VACANT',
          },
    );
  }, [buildings, defaultBuildingId, editingRoom, open, reset]);

  const buildingOptions = useMemo(
    () => buildings.map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` })),
    [buildings],
  );

  const statusOptions = useMemo(() => ROOM_STATUSES.map((st) => ({ value: st, label: st })), []);

  const onSubmit = async (values: CreateRoomInput) => {
    try {
      if (editingRoom) {
        await buildingsService.updateRoom(editingRoom.id, {
          roomNumber: values.roomNumber,
          floor: values.floor,
          roomType: values.roomType,
          monthlyRate: values.monthlyRate,
          status: values.status,
        });
        showToast('Room updated', 'success');
      } else {
        await buildingsService.createRoom(values);
        showToast('Room added', 'success');
      }
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save room', 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={editingRoom ? `Edit Room ${editingRoom.roomNumber}` : 'Add Room'}
      submitLabel={editingRoom ? 'Save Changes' : 'Create Room'}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      {!editingRoom ? (
        <FormSelectField
          name="buildingId"
          control={control}
          label="Building"
          options={buildingOptions}
          required
        />
      ) : null}
      <FormTextField name="roomNumber" control={control} label="Room Number" required />
      <FormTextField name="floor" control={control} label="Floor" type="number" />
      <FormTextField name="roomType" control={control} label="Room Type" />
      <FormTextField
        name="monthlyRate"
        control={control}
        label="Monthly Rate (ETB)"
        type="number"
        required
      />
      <FormSelectField name="status" control={control} label="Status" options={statusOptions} />
    </FormDialog>
  );
}
