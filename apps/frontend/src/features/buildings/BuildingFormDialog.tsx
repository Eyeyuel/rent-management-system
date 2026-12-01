import type { BuildingRecord } from '@rent/shared-types';
import { type CreateBuildingInput, createBuildingSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import type { z } from 'zod';
import { FormDialog, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';

type BuildingFormInput = z.input<typeof createBuildingSchema>;

interface BuildingFormDialogProps {
  open: boolean;
  editingBuilding: BuildingRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function BuildingFormDialog({
  open,
  editingBuilding,
  onClose,
  onSaved,
}: BuildingFormDialogProps) {
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateBuildingInput, BuildingFormInput>(createBuildingSchema, {
    defaultValues: {
      name: '',
      code: '',
      address: '',
      totalFloors: 1,
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      editingBuilding
        ? {
            name: editingBuilding.name,
            code: editingBuilding.code,
            address: editingBuilding.address,
            totalFloors: editingBuilding.totalFloors,
          }
        : { name: '', code: '', address: '', totalFloors: 1 },
    );
  }, [editingBuilding, open, reset]);

  const onSubmit = async (values: CreateBuildingInput) => {
    try {
      if (editingBuilding) {
        await buildingsService.updateBuilding(editingBuilding.id, {
          name: values.name,
          code: values.code,
          address: values.address,
          totalFloors: values.totalFloors,
        });
        showToast('Building updated', 'success');
      } else {
        await buildingsService.createBuilding(values);
        showToast('Building added', 'success');
      }
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save building', 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={editingBuilding ? `Edit ${editingBuilding.name}` : 'Add Building'}
      submitLabel={editingBuilding ? 'Save Changes' : 'Save Building'}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField name="name" control={control} label="Building Name" required />
      <FormTextField
        name="code"
        control={control}
        label="Building Code"
        helperText="Short unique identifier (e.g. BLD-A)"
        required
      />
      <FormTextField name="address" control={control} label="Address" required />
      <FormTextField name="totalFloors" control={control} label="Total Floors" type="number" />
    </FormDialog>
  );
}
