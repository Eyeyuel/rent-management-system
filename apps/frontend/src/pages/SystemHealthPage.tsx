import RefreshIcon from '@mui/icons-material/Refresh';
import { Box, Button, Card, CardContent, Chip, Grid, Stack, Typography } from '@mui/material';
import { formatDisplayDate } from '@rent/shared-utils';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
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
          title="System Status"
          subtitle="Frontend foundation and local NestJS backend connectivity check."
          actions={
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              {isFetching ? 'Checking...' : 'Check Backend'}
            </Button>
          }
        />

        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Card>
              <CardContent>
                <Typography variant="h3" component="h2" gutterBottom>
                  Local Backend Connection
                </Typography>

                {isLoading ? (
                  <LoadingState message="Connecting to local NestJS backend..." />
                ) : null}

                {isError ? (
                  <ErrorState
                    title="Backend not connected"
                    message={
                      error instanceof Error
                        ? error.message
                        : 'Start the Electron desktop host or local backend to verify live health.'
                    }
                    onRetry={() => void refetch()}
                  />
                ) : null}

                {data ? (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip
                        label={`API: ${data.status.toUpperCase()}`}
                        color="success"
                        size="small"
                      />
                      <Chip
                        label={`DB: ${data.database ?? 'not_configured'}`}
                        variant="outlined"
                        size="small"
                      />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Last checked: {formatDisplayDate(data.timestamp, 'yyyy-MM-dd HH:mm:ss')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Uptime: {data.uptimeSeconds}s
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
                  Active UI Foundation
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Configured for offline Windows packaging with relative Vite assets and HashRouter.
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
