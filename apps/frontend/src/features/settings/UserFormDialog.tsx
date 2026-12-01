import { USER_ROLES } from '@rent/shared-types';
import { type CreateUserInput, createUserSchema } from '@rent/shared-validation';
import { useEffect, useMemo } from 'react';
import { FormDialog, FormSelectField, FormTextField, useToast } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { usersService } from '../../services/users-audit.service.ts';

interface UserFormDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => Promise<void>;
}

export function UserFormDialog({ open, onClose, onCreated }: UserFormDialogProps) {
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

  const roleOptions = useMemo(() => USER_ROLES.map((r) => ({ value: r, label: r })), []);

  const onSubmit = async (values: CreateUserInput) => {
    try {
      await usersService.createUser(values);
      showToast(`Created user ${values.username}`, 'success');
      onClose();
      await onCreated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create user', 'error');
    }
  };

  return (
    <FormDialog
      open={open}
      title="Create Staff Account"
      submitLabel="Create User"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <FormTextField name="fullName" control={control} label="Full Name" required />
      <FormTextField name="username" control={control} label="Username" required />
      <FormTextField
        name="password"
        control={control}
        label="Initial Password"
        type="password"
        enablePasswordToggle
        helperText="Minimum 8 characters"
        required
      />
      <FormSelectField name="role" control={control} label="Role" options={roleOptions} />
    </FormDialog>
  );
}
