import { Alert, FormControlLabel, FormHelperText, Stack, Switch } from '@mui/material';
import type { UtilityTemplateRecord } from '@rent/shared-types';
import {
  type CreateUtilityTemplateInput,
  createUtilityTemplateSchema,
} from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { buildingsService } from '../../services/buildings.service.ts';

type UtilityTemplateFormInput = z.input<typeof createUtilityTemplateSchema>;

interface UtilityTemplateDialogProps {
  open: boolean;
  buildingId: string;
  editingUtility: UtilityTemplateRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function UtilityTemplateDialog({
  open,
  buildingId,
  editingUtility,
  onClose,
  onSaved,
}: UtilityTemplateDialogProps) {
  const { t } = useTranslation('buildings');
  const { showToast } = useToast();

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<CreateUtilityTemplateInput, UtilityTemplateFormInput>(
    createUtilityTemplateSchema,
    {
      defaultValues: {
        name: '',
        lineType: 'UTILITY',
        billingMode: 'FIXED',
        defaultAmount: 0,
        unitLabel: '',
        unitRate: 0,
        isActive: true,
        applyToActiveLeases: false,
      },
    },
  );

  const billingMode = useWatch({ control, name: 'billingMode' });

  useEffect(() => {
    if (!open) return;
    reset(
      editingUtility
        ? {
            name: editingUtility.name,
            lineType: editingUtility.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
            billingMode: editingUtility.billingMode,
            defaultAmount: editingUtility.defaultAmountCents / 100,
            unitLabel: editingUtility.unitLabel ?? 'm²',
            unitRate: editingUtility.unitRateCents / 100,
            isActive: editingUtility.isActive,
            applyToActiveLeases: false,
          }
        : {
            name: '',
            lineType: 'UTILITY',
            billingMode: 'FIXED',
            defaultAmount: 0,
            unitLabel: 'm²',
            unitRate: 0,
            isActive: true,
            applyToActiveLeases: false,
          },
    );
  }, [editingUtility, open, reset]);

  const categoryOptions = useMemo(
    () => [
      { value: 'UTILITY', label: t('utilities.categories.UTILITY') },
      { value: 'SERVICE_FEE', label: t('utilities.categories.SERVICE_FEE') },
    ],
    [t],
  );

  const modeOptions = useMemo(
    () => [
      { value: 'FIXED', label: t('utilities.modes.FIXED') },
      { value: 'PER_SQM', label: t('utilities.modes.PER_SQM') },
    ],
    [t],
  );

  const onSubmit = async (values: CreateUtilityTemplateInput) => {
    try {
      const payload: CreateUtilityTemplateInput = {
        ...values,
        unitLabel: values.billingMode === 'PER_SQM' ? 'm²' : undefined,
        unitRate: values.billingMode === 'PER_SQM' ? values.unitRate : 0,
        defaultAmount: values.billingMode === 'FIXED' ? values.defaultAmount : 0,
        applyToActiveLeases: Boolean(values.applyToActiveLeases),
      };
      if (editingUtility) {
        await buildingsService.updateUtility(editingUtility.id, payload);
      } else {
        await buildingsService.createUtility(buildingId, payload);
      }
      showToast(t('utilities.toasts.saved'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('utilities.toasts.saveError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={editingUtility ? t('utilities.editUtility') : t('utilities.addUtility')}
      submitLabel={t('utilities.form.saveUtility')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField
        name="name"
        control={control}
        label={t('utilities.form.name')}
        helperText={t('utilities.form.nameHelper')}
        required
      />
      <FormSelectField
        name="lineType"
        control={control}
        label={t('utilities.form.category')}
        options={categoryOptions}
        required
      />
      <FormSelectField
        name="billingMode"
        control={control}
        label={t('utilities.form.billingMode')}
        options={modeOptions}
        required
      />
      {billingMode === 'PER_SQM' ? (
        <>
          <FormTextField
            name="unitRate"
            control={control}
            label={t('utilities.form.pricePerSqm')}
            type="number"
          />
          <Alert severity="info" variant="outlined">
            {t('utilities.form.perSqmHint')}
          </Alert>
        </>
      ) : (
        <FormTextField
          name="defaultAmount"
          control={control}
          label={t('utilities.form.fixedAmount')}
          type="number"
        />
      )}
      <Controller
        name="isActive"
        control={control}
        render={({ field }) => (
          <FormControlLabel
            control={
              <Switch
                checked={Boolean(field.value)}
                onChange={(_, checked) => field.onChange(checked)}
              />
            }
            label={t('utilities.form.isActive')}
          />
        )}
      />
      <Controller
        name="applyToActiveLeases"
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
              label={t('utilities.form.applyToActiveLeases')}
            />
            <FormHelperText sx={{ mt: 0 }}>
              {t('utilities.form.applyToActiveLeasesHelper')}
            </FormHelperText>
          </Stack>
        )}
      />
    </FormDialog>
  );
}
