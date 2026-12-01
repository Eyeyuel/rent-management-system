import { type ButtonProps, Typography } from '@mui/material';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useZodForm } from '../hooks/useZodForm.ts';
import { FormDialog } from './form/FormDialog.tsx';
import { FormTextField } from './form/FormTextField.tsx';

interface ConfirmReasonDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  confirmColor?: ButtonProps['color'];
  reasonLabel?: string;
  schema: z.ZodType<{ reason: string }, { reason: string }>;
  onClose: () => void;
  onConfirm: (values: { reason: string }) => Promise<void>;
}

/**
 * Reusable confirmation modal requiring a validated reason (terminations, reversals, voids).
 */
export function ConfirmReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmColor = 'error',
  reasonLabel,
  schema,
  onClose,
  onConfirm,
}: ConfirmReasonDialogProps) {
  const { t } = useTranslation('common');
  const resolvedReasonLabel = reasonLabel ?? t('labels.reason');
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm(schema, {
    defaultValues: { reason: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ reason: '' });
    }
  }, [open, reset]);

  return (
    <FormDialog
      open={open}
      title={title}
      submitLabel={confirmLabel}
      submitColor={confirmColor}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onConfirm)(event)}
    >
      {description ? (
        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>
      ) : null}
      <FormTextField name="reason" control={control} label={resolvedReasonLabel} required />
    </FormDialog>
  );
}
