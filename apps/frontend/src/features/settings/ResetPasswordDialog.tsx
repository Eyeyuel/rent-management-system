import type { UserRecord } from '@rent/shared-types';
import { type ResetUserPasswordInput, resetUserPasswordSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { usersService } from '../../services/users-audit.service.ts';

interface ResetPasswordDialogProps {
  user: UserRecord | null;
  onClose: () => void;
  onResetSaved: () => Promise<void>;
}

export function ResetPasswordDialog({ user, onClose, onResetSaved }: ResetPasswordDialogProps) {
  const { t } = useTranslation('settings');
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm(resetUserPasswordSchema, {
    defaultValues: { newPassword: '' },
  });

  useEffect(() => {
    if (user) {
      reset({ newPassword: '' });
    }
  }, [reset, user]);

  const onSubmit = async (values: ResetUserPasswordInput) => {
    if (!user) return;
    try {
      const res = await usersService.resetPassword(user.id, values);
      showToast(
        t('users.resetToast', {
          username: user.username,
          count: res.revokedSessions,
        }),
        'success',
      );
      onClose();
      await onResetSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('users.resetError'), 'error');
    }
  };

  return (
    <FormDialog
      open={Boolean(user)}
      title={t('users.resetTitle', { username: user?.username ?? '' })}
      submitLabel={t('users.resetSubmit')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField
        name="newPassword"
        control={control}
        label={t('users.newPassword')}
        type="password"
        enablePasswordToggle
        helperText={t('users.newPasswordHelper')}
        required
      />
    </FormDialog>
  );
}
