import { Alert, Button, Stack } from '@mui/material';
import { type LoginInput, loginSchema } from '@rent/shared-validation';
import { useState } from 'react';
import { FormTextField } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { authService } from '../../services/auth.service.ts';
import { useAppStore } from '../../stores/app-store.ts';

export function LoginForm() {
  const setAuthSession = useAppStore((state) => state.setAuthSession);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useZodForm(loginSchema, {
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginInput) => {
    setSubmitError(null);
    try {
      const response = await authService.login(values);
      setAuthSession(response.token, response.user);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to sign in');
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
          name="username"
          control={control}
          id="login-username"
          label="Username"
          required
          autoComplete="username"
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
          id="login-password"
          label="Password"
          type="password"
          enablePasswordToggle
          required
          autoComplete="current-password"
        />

        <Button type="submit" variant="contained" size="large" disabled={isSubmitting}>
          {isSubmitting ? 'Signing In...' : 'Sign In'}
        </Button>
      </Stack>
    </form>
  );
}
