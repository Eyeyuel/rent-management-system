import {
  Divider,
  FormControlLabel,
  FormHelperText,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import type { BuildingRecord } from '@rent/shared-types';
import { type CreateBuildingInput, createBuildingSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';

type BuildingFormInput = z.input<typeof createBuildingSchema>;

interface BuildingFormDialogProps {
  open: boolean;
  editingBuilding: BuildingRecord | null;
  onClose: () => void;
  onSaved: (saved: BuildingRecord) => Promise<void>;
}

export function BuildingFormDialog({
  open,
  editingBuilding,
  onClose,
  onSaved,
}: BuildingFormDialogProps) {
  const { t } = useTranslation('buildings');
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
      defaultVatEnabled: false,
      defaultWithholdingRatePercent: 0,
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
            defaultVatEnabled: editingBuilding.defaultVatEnabled,
            defaultWithholdingRatePercent: editingBuilding.defaultWithholdingRateBps / 100,
          }
        : {
            name: '',
            code: '',
            address: '',
            totalFloors: 1,
            defaultVatEnabled: false,
            defaultWithholdingRatePercent: 0,
          },
    );
  }, [editingBuilding, open, reset]);

  const onSubmit = async (values: CreateBuildingInput) => {
    try {
      let saved: BuildingRecord;
      if (editingBuilding) {
        saved = await buildingsService.updateBuilding(editingBuilding.id, {
          name: values.name,
          code: values.code,
          address: values.address,
          totalFloors: values.totalFloors,
          defaultVatEnabled: values.defaultVatEnabled,
          defaultWithholdingRatePercent: values.defaultWithholdingRatePercent,
        });
        showToast(t('toasts.buildingUpdated'), 'success');
      } else {
        saved = await buildingsService.createBuilding(values);
        showToast(t('toasts.buildingAdded'), 'success');
      }
      onClose();
      await onSaved(saved);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.buildingSaveError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={
        editingBuilding
          ? t('form.editBuildingTitle', { name: editingBuilding.name })
          : t('addBuilding')
      }
      submitLabel={editingBuilding ? t('form.saveChanges') : t('form.saveBuilding')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField name="name" control={control} label={t('form.buildingName')} required />
      <FormTextField
        name="code"
        control={control}
        label={t('form.buildingCode')}
        helperText={t('form.codeHelper')}
        required
      />
      <FormTextField name="address" control={control} label={t('form.address')} required />
      <FormTextField
        name="totalFloors"
        control={control}
        label={t('form.totalFloors')}
        helperText={t('form.totalFloorsHelper')}
        type="number"
        slotProps={{ htmlInput: { min: 0, max: 100, step: 1 } }}
      />
      <Divider sx={{ my: 0.5 }} />
      <Typography variant="subtitle2" color="text.secondary">
        {t('form.taxSettingsHeading')}
      </Typography>
      <Controller
        name="defaultVatEnabled"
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
              label={t('form.defaultVatLabel')}
            />
            <FormHelperText sx={{ mt: 0 }}>{t('form.defaultVatHelper')}</FormHelperText>
          </Stack>
        )}
      />
      <FormTextField
        name="defaultWithholdingRatePercent"
        control={control}
        label={t('form.defaultWithholdingLabel')}
        helperText={t('form.defaultWithholdingHelper')}
        type="number"
      />
    </FormDialog>
  );
}
