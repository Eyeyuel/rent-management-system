import { FormControlLabel, Stack, Switch } from '@mui/material';
import type { LeaseRecord } from '@rent/shared-types';
import {
  type UpdateLeaseLitigationInput,
  updateLeaseLitigationSchema,
} from '@rent/shared-validation';
import { useEffect, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormDialog,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';

type LitigationFormInput = z.input<typeof updateLeaseLitigationSchema>;

interface LeaseLitigationDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function LeaseLitigationDialog({ lease, onClose, onSaved }: LeaseLitigationDialogProps) {
  const { t } = useTranslation(['tenants', 'common']);
  const { showToast } = useToast();
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm<UpdateLeaseLitigationInput, LitigationFormInput>(updateLeaseLitigationSchema, {
    defaultValues: {
      isUnderLitigation: false,
      litigationSince: todayIso,
      litigationNotes: '',
    },
  });

  useEffect(() => {
    if (!lease) return;
    reset({
      isUnderLitigation: Boolean(lease.isUnderLitigation),
      litigationSince: lease.litigationSince ? lease.litigationSince.slice(0, 10) : todayIso,
      litigationNotes: lease.litigationNotes ?? '',
    });
  }, [lease, reset, todayIso]);

  const watchedLitigation = useWatch({ control, name: 'isUnderLitigation' });

  const onSubmit = async (values: UpdateLeaseLitigationInput) => {
    if (!lease) return;
    try {
      await tenantsLeasesService.updateLeaseLitigation(lease.id, {
        isUnderLitigation: values.isUnderLitigation,
        litigationSince: values.isUnderLitigation ? values.litigationSince : null,
        litigationNotes: values.isUnderLitigation ? values.litigationNotes : null,
      });
      showToast(t('tenants:litigation.savedToast'), 'success');
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('tenants:litigation.errorToast'), 'error');
    }
  };

  return (
    <FormDialog
      open={Boolean(lease)}
      maxWidth="sm"
      title={t('tenants:litigation.dialogTitle', { leaseNumber: lease?.leaseNumber ?? '' })}
      submitLabel={t('tenants:litigation.saveButton')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
    >
      <Stack spacing={2}>
        <Controller
          name="isUnderLitigation"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={
                <Switch
                  checked={Boolean(field.value)}
                  color="error"
                  onChange={(_e, checked) => field.onChange(checked)}
                />
              }
              label={t('tenants:litigation.toggleLabel')}
            />
          )}
        />

        {watchedLitigation ? (
          <>
            <DualCalendarDateField
              name="litigationSince"
              control={control}
              label={t('tenants:litigation.sinceLabel')}
            />
            <FormTextField
              name="litigationNotes"
              control={control}
              label={t('tenants:litigation.notesLabel')}
              placeholder={t('tenants:litigation.notesPlaceholder')}
              multiline
              rows={3}
            />
          </>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
