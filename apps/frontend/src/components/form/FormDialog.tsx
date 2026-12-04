import { Button, Stack, Tooltip, type Breakpoint, type ButtonProps } from '@mui/material';
import type { FormEventHandler, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog } from '../AppDialog.tsx';

export interface FormDialogSecondaryAction {
  label: string;
  onClick: () => void;
  variant?: ButtonProps['variant'];
  color?: ButtonProps['color'];
  disabled?: boolean;
  disabledTooltip?: string;
}

interface FormDialogProps {
  open: boolean;
  title: string;
  submitLabel: string;
  submitVariant?: ButtonProps['variant'];
  submitColor?: ButtonProps['color'];
  secondaryAction?: FormDialogSecondaryAction;
  isSubmitting?: boolean;
  submitDisabled?: boolean;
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
  submitVariant = 'contained',
  submitColor = 'primary',
  secondaryAction,
  isSubmitting = false,
  submitDisabled = false,
  maxWidth = 'sm',
  onClose,
  onSubmit,
  children,
}: FormDialogProps) {
  const { t } = useTranslation('common');

  const secondaryButton = secondaryAction ? (
    <Button
      type="button"
      variant={secondaryAction.variant ?? 'contained'}
      color={secondaryAction.color ?? 'primary'}
      disabled={isSubmitting || secondaryAction.disabled}
      onClick={secondaryAction.onClick}
    >
      {secondaryAction.label}
    </Button>
  ) : null;

  return (
    <AppDialog open={open} title={title} maxWidth={maxWidth} onClose={onClose}>
      <form noValidate onSubmit={onSubmit}>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {children}
          <Stack
            direction="row"
            spacing={1}
            sx={{ justifyContent: 'flex-end', flexWrap: 'wrap', pt: 1 }}
            useFlexGap
          >
            <Button onClick={onClose} disabled={isSubmitting}>
              {t('actions.cancel')}
            </Button>
            <Button
              type="submit"
              variant={submitVariant}
              color={submitColor}
              disabled={isSubmitting || submitDisabled}
            >
              {submitLabel}
            </Button>
            {secondaryAction && secondaryButton ? (
              secondaryAction.disabled && secondaryAction.disabledTooltip ? (
                <Tooltip title={secondaryAction.disabledTooltip}>
                  <span>{secondaryButton}</span>
                </Tooltip>
              ) : (
                secondaryButton
              )
            ) : null}
          </Stack>
        </Stack>
      </form>
    </AppDialog>
  );
}
