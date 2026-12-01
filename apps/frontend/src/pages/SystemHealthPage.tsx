import RefreshIcon from '@mui/icons-material/Refresh';
import { Box, Button, Card, CardContent, Chip, Grid, Stack, Typography } from '@mui/material';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { ErrorState, LoadingState, PageHeader } from '../components/index.ts';
import { DocumentPocCard } from '../features/health/DocumentPocCard.tsx';
import { healthService } from '../services/health.service.ts';
import { queryKeys } from '../services/query-keys.ts';

const STACK_CHIPS = [
  'React + Vite',
  'MUI Theme',
  'HashRouter',
  'TanStack Query',
  'Zustand',
  'Zod Validation',
  'Motion',
] as const;

export function SystemHealthPage() {
  const { t } = useTranslation('health');
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.systemHealth,
    queryFn: () => healthService.getHealth(),
    retry: false,
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <Stack spacing={3}>
        <PageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          actions={
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              {isFetching ? t('checking') : t('checkBackend')}
            </Button>
          }
        />

        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Card>
              <CardContent>
                <Typography variant="h3" component="h2" gutterBottom>
                  {t('backendConnection')}
                </Typography>

                {isLoading ? <LoadingState message={t('connecting')} /> : null}

                {isError ? (
                  <ErrorState
                    title={t('backendNotConnected')}
                    message={error instanceof Error ? error.message : t('backendFallbackError')}
                    onRetry={() => void refetch()}
                  />
                ) : null}

                {data ? (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip
                        label={t('apiLabel', { status: data.status.toUpperCase() })}
                        color="success"
                        size="small"
                      />
                      <Chip
                        label={t('dbLabel', {
                          database: data.database ?? t('notConfigured'),
                        })}
                        variant="outlined"
                        size="small"
                      />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {t('lastChecked', {
                        time: formatDisplayDate(data.timestamp, 'yyyy-MM-dd HH:mm:ss'),
                      })}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('uptime', { seconds: data.uptimeSeconds })}
                    </Typography>
                  </Stack>
                ) : null}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 5 }}>
            <Card>
              <CardContent>
                <Typography variant="h3" component="h2" gutterBottom>
                  {t('uiFoundation')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {t('uiFoundationDesc')}
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {STACK_CHIPS.map((label) => (
                    <Chip key={label} label={label} size="small" variant="outlined" />
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <DocumentPocCard />
      </Stack>
    </motion.div>
  );
}
