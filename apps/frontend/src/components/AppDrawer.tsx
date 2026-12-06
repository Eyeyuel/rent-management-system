import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import CloseIcon from '@mui/icons-material/Close';
import { Box, Button, Divider, Drawer, IconButton, Stack, Typography } from '@mui/material';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';

interface AppDrawerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  children: ReactNode;
  width?: number;
}

export function AppDrawer({
  open,
  title,
  onClose,
  onBack,
  backLabel,
  children,
  width = 420,
}: AppDrawerProps) {
  const { t } = useTranslation('common');
  const titleId = useId();

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { width: { xs: '100%', sm: width } },
          'aria-labelledby': titleId,
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 2.5,
          py: 2,
        }}
      >
        <Stack spacing={0.5} sx={{ minWidth: 0, flex: 1, alignItems: 'flex-start' }}>
          {onBack ? (
            <Button
              size="small"
              variant="text"
              startIcon={<ArrowBackRoundedIcon fontSize="small" />}
              onClick={onBack}
              sx={{ ml: -1, px: 1, minHeight: 28 }}
            >
              {backLabel ?? t('actions.back')}
            </Button>
          ) : null}
          <Typography id={titleId} variant="h3" component="h2">
            {title}
          </Typography>
        </Stack>
        <IconButton aria-label={t('actions.closePanel')} onClick={onClose} size="small">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
      <Divider />
      <Box sx={{ p: 2.5, flex: 1, overflowY: 'auto' }}>{children}</Box>
    </Drawer>
  );
}
