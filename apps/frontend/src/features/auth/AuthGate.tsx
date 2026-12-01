import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Box, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { APP_CONFIG } from '@rent/shared-config';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState, LanguageSwitcher, LoadingState } from '../../components/index.ts';
import { authService } from '../../services/auth.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { LoginForm } from './LoginForm.tsx';
import { SetupAdminForm } from './SetupAdminForm.tsx';

export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('auth');
  const queryClient = useQueryClient();
  const sessionToken = useAppStore((state) => state.sessionToken);
  const currentUser = useAppStore((state) => state.currentUser);

  const setupQuery = useQuery({
    queryKey: ['auth-setup-status'],
    queryFn: () => authService.getSetupStatus(),
    enabled: !sessionToken,
    retry: false,
  });

  if (sessionToken && currentUser) {
    return <>{children}</>;
  }

  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        py: 4,
      }}
    >
      <Container maxWidth="xs">
        <Card variant="outlined" sx={{ p: 3 }}>
          <CardContent>
            <Stack spacing={3}>
              <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: 'center', justifyContent: 'space-between' }}
              >
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: '2.25rem',
                      height: '2.25rem',
                      flexShrink: 0,
                      borderRadius: '999px',
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      backgroundImage:
                        'linear-gradient(135deg, hsl(210, 98%, 60%) 0%, hsl(210, 100%, 35%) 100%)',
                      color: 'hsla(210, 100%, 95%, 0.95)',
                      border: '1px solid hsl(210, 100%, 55%)',
                      boxShadow: 'inset 0 2px 5px rgba(255, 255, 255, 0.3)',
                    }}
                  >
                    <LockOutlinedIcon fontSize="small" />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {APP_CONFIG.name}
                    </Typography>
                    <Typography variant="h2" component="h1">
                      {setupQuery.isLoading
                        ? t('checkingWorkspace')
                        : setupQuery.isError
                          ? t('connectionError')
                          : setupQuery.data?.needsSetup
                            ? t('initialAdminSetup')
                            : t('signIn')}
                    </Typography>
                  </Box>
                </Stack>
                <LanguageSwitcher compact />
              </Stack>

              {setupQuery.isLoading ? <LoadingState message={t('checkingWorkspaceDesc')} /> : null}

              {setupQuery.isError ? (
                <ErrorState
                  title={t('unableToReachBackend')}
                  message={
                    setupQuery.error instanceof Error
                      ? setupQuery.error.message
                      : t('startDesktopHost')
                  }
                  onRetry={() => void setupQuery.refetch()}
                />
              ) : null}

              {setupQuery.data?.needsSetup ? (
                <>
                  <Typography variant="body2" color="text.secondary">
                    {t('setupDescription')}
                  </Typography>
                  <SetupAdminForm
                    onCompleted={() => {
                      void queryClient.invalidateQueries({ queryKey: ['auth-setup-status'] });
                    }}
                  />
                </>
              ) : null}

              {setupQuery.data && !setupQuery.data.needsSetup ? <LoginForm /> : null}
            </Stack>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
