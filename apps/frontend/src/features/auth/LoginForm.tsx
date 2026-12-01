import { Alert, Button, Stack } from '@mui/material';
import { type LoginInput, loginSchema } from '@rent/shared-validation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { authService } from '../../services/auth.service.ts';
import { useAppStore } from '../../stores/app-store.ts';

export function LoginForm() {
  const { t } = useTranslation('auth');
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
      setSubmitError(error instanceof Error ? error.message : t('unableToSignIn'));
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
          label={t('username')}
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
          label={t('password')}
          type="password"
          enablePasswordToggle
          required
          autoComplete="current-password"
        />

        <Button type="submit" variant="contained" size="large" disabled={isSubmitting}>
          {isSubmitting ? t('signingIn') : t('signIn')}
        </Button>
      </Stack>
    </form>
  );
}
