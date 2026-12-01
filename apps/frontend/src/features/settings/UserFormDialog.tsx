import { USER_ROLES } from '@rent/shared-types';
import { type CreateUserInput, createUserSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { usersService } from '../../services/users-audit.service.ts';

interface UserFormDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => Promise<void>;
}

export function UserFormDialog({ open, onClose, onCreated }: UserFormDialogProps) {
  const { t } = useTranslation(['settings', 'common']);
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useZodForm(createUserSchema, {
    defaultValues: {
      fullName: '',
      username: '',
      password: '',
      role: 'STAFF',
    },
  });

  useEffect(() => {
    if (open) {
      reset({ fullName: '', username: '', password: '', role: 'STAFF' });
    }
  }, [open, reset]);

  const roleOptions = useMemo(
    () => USER_ROLES.map((r) => ({ value: r, label: t(`common:status.${r}`) })),
    [t],
  );

  const onSubmit = async (values: CreateUserInput) => {
    try {
      await usersService.createUser(values);
      showToast(t('settings:users.createdToast', { username: values.username }), 'success');
      onClose();
      await onCreated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('settings:users.createError'), 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title={t('settings:users.createTitle')}
      submitLabel={t('settings:users.createSubmit')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField
        name="fullName"
        control={control}
        label={t('settings:users.columns.fullName')}
        required
      />
      <FormTextField
        name="username"
        control={control}
        label={t('settings:users.columns.username')}
        required
      />
      <FormTextField
        name="password"
        control={control}
        label={t('settings:users.initialPassword')}
        type="password"
        enablePasswordToggle
        helperText={t('settings:users.passwordHelper')}
        required
      />
      <FormSelectField
        name="role"
        control={control}
        label={t('settings:users.columns.role')}
        options={roleOptions}
      />
    </FormDialog>
  );
}
