import { Alert, Button, Stack } from '@mui/material';
import { type SetupAdminInput, setupAdminSchema } from '@rent/shared-validation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/index.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { authService } from '../../services/auth.service.ts';
import { useAppStore } from '../../stores/app-store.ts';

export function SetupAdminForm({ onCompleted }: { onCompleted?: () => void }) {
  const { t } = useTranslation('auth');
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
      setSubmitError(error instanceof Error ? error.message : t('unableToCreateAdmin'));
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
          label={t('fullName')}
          required
          autoComplete="name"
        />

        <FormTextField
          name="username"
          control={control}
          id="setup-username"
          label={t('adminUsername')}
          required
          autoComplete="username"
          helperText={t('usernameHelper')}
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
          label={t('password')}
          type="password"
          enablePasswordToggle
          required
          autoComplete="new-password"
          helperText={t('passwordHelper')}
        />

        <Button type="submit" variant="contained" size="large" disabled={isSubmitting}>
          {isSubmitting ? t('creatingAccount') : t('createAdminAccount')}
        </Button>
      </Stack>
    </form>
  );
}
