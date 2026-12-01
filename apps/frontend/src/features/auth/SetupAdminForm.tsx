import { Alert, Button, Stack } from '@mui/material';
import { type SetupAdminInput, setupAdminSchema } from '@rent/shared-validation';
import { useState } from 'react';
import { FormTextField } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { authService } from '../../services/auth.service.ts';
import { useAppStore } from '../../stores/app-store.ts';

export function SetupAdminForm({ onCompleted }: { onCompleted?: () => void }) {
  const setAuthSession = useAppStore((state) => state.setAuthSession);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useZodForm(setupAdminSchema, {
    defaultValues: {
      fullName: '',
      username: '',
      password: '',
    },
  });

  const onSubmit = async (values: SetupAdminInput) => {
    setSubmitError(null);
    try {
      const response = await authService.setupAdmin(values);
      setAuthSession(response.token, response.user);
      onCompleted?.();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to create administrator account',
      );
    }
  };

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      <Stack spacing={2.5}>
        {submitError ? (
          <Alert severity="error" role="alert">
            {submitError}
          </Alert>
        ) : null}

        <FormTextField
          name="fullName"
          control={control}
          id="setup-fullname"
          label="Full Name"
          required
          autoComplete="name"
        />

        <FormTextField
          name="username"
          control={control}
          id="setup-username"
          label="Admin Username"
          required
          autoComplete="username"
          helperText="Letters, numbers, ., _, and - (min 3 chars)"
          slotProps={{
            htmlInput: {
              autoCorrect: 'off',
              autoCapitalize: 'none',
              spellCheck: false,
            },
          }}
        />

        <FormTextField
          name="password"
          control={control}
          id="setup-password"
          label="Password"
          type="password"
          enablePasswordToggle
          required
          autoComplete="new-password"
          helperText="Minimum 8 characters"
        />

        <Button type="submit" variant="contained" size="large" disabled={isSubmitting}>
          {isSubmitting ? 'Creating Account...' : 'Create Admin Account'}
        </Button>
      </Stack>
    </form>
  );
}
