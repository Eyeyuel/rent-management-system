import { Button, Stack, type Breakpoint, type ButtonProps } from '@mui/material';
import type { FormEventHandler, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog } from '../AppDialog.tsx';

interface FormDialogProps {
  open: boolean;
  title: string;
  submitLabel: string;
  submitColor?: ButtonProps['color'];
  isSubmitting?: boolean;
  maxWidth?: Breakpoint;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}

/**
 * Standardized accessible modal dialog wrapping a native form with Cancel/Submit actions.
 */
export function FormDialog({
  open,
  title,
  submitLabel,
  submitColor = 'primary',
  isSubmitting = false,
  maxWidth = 'sm',
  onClose,
  onSubmit,
  children,
}: FormDialogProps) {
  const { t } = useTranslation('common');

  return (
    <AppDialog open={open} title={title} maxWidth={maxWidth} onClose={onClose}>
      <form noValidate onSubmit={onSubmit}>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {children}
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', pt: 1 }}>
            <Button onClick={onClose} disabled={isSubmitting}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" variant="contained" color={submitColor} disabled={isSubmitting}>
              {submitLabel}
            </Button>
          </Stack>
        </Stack>
      </form>
    </AppDialog>
  );
}
