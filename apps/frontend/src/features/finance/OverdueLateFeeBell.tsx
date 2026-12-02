import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import {
  Badge,
  Box,
  Button,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type { OverdueChargePromptRecord } from '@rent/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { hasRole } from '../../services/users-audit.service.ts';
import { useAppStore } from '../../stores/app-store.ts';
import { LateFeeDecisionDialog } from './LateFeeDecisionDialog.tsx';

export function OverdueLateFeeBell() {
  const { t } = useTranslation('dashboard');
  const formatMoney = useFormatMoney();
  const currentUser = useAppStore((s) => s.currentUser);
  const sessionToken = useAppStore((s) => s.sessionToken);
  const activeBuildingId = useAppStore((s) => s.activeBuildingId);
  const canDecide = hasRole(currentUser?.role, ['ADMIN', 'ACCOUNTANT']);

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [selectedPrompt, setSelectedPrompt] = useState<OverdueChargePromptRecord | null>(null);

  const promptsQuery = useQuery({
    queryKey: queryKeys.overduePrompts(activeBuildingId),
    queryFn: () => financeService.listOverduePrompts(activeBuildingId || undefined),
    enabled: Boolean(sessionToken) && canDecide,
    refetchInterval: 60_000,
  });

  if (!canDecide) return null;

  const prompts = promptsQuery.data ?? [];

  return (
    <>
      <Tooltip title={t('overview.notifications.bellTooltip')}>
        <IconButton
          color="inherit"
          size="small"
          aria-label={t('overview.notifications.bellTooltip')}
          onClick={(e) => setAnchorEl(e.currentTarget)}
        >
          <Badge badgeContent={prompts.length} color="warning" max={99}>
            <NotificationsOutlinedIcon fontSize="small" />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: { width: 380, maxWidth: '92vw', p: 2 },
          },
        }}
      >
        <Stack spacing={1.25}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {t('overview.notifications.title')}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t('overview.notifications.subtitle')}
            </Typography>
          </Box>
          <Divider />
          {prompts.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
              {t('overview.notifications.empty')}
            </Typography>
          ) : (
            <List dense disablePadding sx={{ maxHeight: 320, overflowY: 'auto' }}>
              {prompts.map((prompt, index) => (
                <Box key={prompt.chargeId}>
                  {index > 0 ? <Divider /> : null}
                  <ListItem disableGutters sx={{ py: 1, gap: 1 }}>
                    <ListItemText
                      primary={`${prompt.tenantName} (Room ${prompt.roomNumber})`}
                      secondary={`${prompt.periodMonth} • ${t(
                        'overview.notifications.daysOverdue',
                        { days: prompt.daysOverdue },
                      )} • ${t('overview.notifications.outstandingLabel', {
                        amount: formatMoney(prompt.outstandingCents),
                      })}`}
                      slotProps={{
                        primary: { variant: 'body2', noWrap: true, sx: { fontWeight: 600 } },
                        secondary: { variant: 'caption' },
                      }}
                    />
                    <Button
                      size="small"
                      variant="outlined"
                      color="warning"
                      onClick={() => {
                        setAnchorEl(null);
                        setSelectedPrompt(prompt);
                      }}
                    >
                      {t('overview.notifications.reviewAction')}
                    </Button>
                  </ListItem>
                </Box>
              ))}
            </List>
          )}
        </Stack>
      </Popover>

      <LateFeeDecisionDialog prompt={selectedPrompt} onClose={() => setSelectedPrompt(null)} />
    </>
  );
}
