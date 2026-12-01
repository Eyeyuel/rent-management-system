import type { UserRecord } from '@rent/shared-types';
import { type ResetUserPasswordInput, resetUserPasswordSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import { FormDialog, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { usersService } from '../../services/users-audit.service.ts';

interface ResetPasswordDialogProps {
  user: UserRecord | null;
  onClose: () => void;
  onResetSaved: () => Promise<void>;
}

export function ResetPasswordDialog({ user, onClose, onResetSaved }: ResetPasswordDialogProps) {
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
        `Reset password for ${user.username} (${res.revokedSessions} session(s) revoked)`,
        'success',
      );
      onClose();
      await onResetSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset password', 'error');
    }
  };

  return (
    <FormDialog
      open={Boolean(user)}
      title={`Reset Password — ${user?.username ?? ''}`}
      submitLabel="Save Password"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField
        name="newPassword"
        control={control}
        label="New Password"
        type="password"
        enablePasswordToggle
        helperText="Minimum 8 characters (revokes existing sessions)"
        required
      />
    </FormDialog>
  );
}
