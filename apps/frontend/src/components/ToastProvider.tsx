import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloseIcon from '@mui/icons-material/Close';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import InfoRoundedIcon from '@mui/icons-material/InfoRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import {
  type AlertColor,
  Box,
  Button,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  Typography,
  alpha,
} from '@mui/material';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { type ToastAction, ToastContext, type ToastOptions } from './toast-context.ts';

interface ToastState {
  open: boolean;
  message: string;
  description?: string;
  severity: AlertColor;
  actions?: ToastAction[];
  durationMs?: number;
}

const SEVERITY_ICON = {
  success: CheckCircleRoundedIcon,
  error: ErrorRoundedIcon,
  warning: WarningAmberRoundedIcon,
  info: InfoRoundedIcon,
} as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>({
    open: false,
    message: '',
    severity: 'info',
  });

  const showToast = useCallback(
    (message: string, severity: AlertColor = 'info', options?: ToastOptions) => {
      setToast({
        open: true,
        message,
        description: options?.description,
        severity,
        actions: options?.actions,
        durationMs: options?.durationMs,
      });
    },
    [],
  );

  const handleClose = useCallback(() => {
    setToast((prev) => ({ ...prev, open: false }));
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  const hasActions = Boolean(toast.actions && toast.actions.length > 0);
  const autoHideDuration = toast.durationMs ?? (hasActions ? 7000 : 4000);
  const SeverityIcon = SEVERITY_ICON[toast.severity];

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Snackbar
        open={toast.open}
        autoHideDuration={autoHideDuration}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        sx={{ maxWidth: { xs: 'calc(100vw - 24px)', sm: 520 } }}
      >
        <Paper
          role="alert"
          elevation={6}
          sx={(theme) => ({
            width: '100%',
            minWidth: { xs: 280, sm: 360 },
            maxWidth: 520,
            bgcolor: 'background.paper',
            color: 'text.primary',
            border: '1px solid',
            borderColor: 'divider',
            borderLeft: '4px solid',
            borderLeftColor: `${toast.severity}.main`,
            borderRadius: 2.5,
            px: 2,
            py: 1.5,
            boxShadow:
              theme.palette.mode === 'dark'
                ? '0 12px 32px rgba(0, 0, 0, 0.55)'
                : '0 12px 32px rgba(15, 23, 42, 0.14)',
          })}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <Box
              sx={(theme) => ({
                width: 28,
                height: 28,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                mt: 0.125,
                bgcolor: alpha(theme.palette[toast.severity].main, 0.12),
                color: `${toast.severity}.main`,
              })}
            >
              <SeverityIcon fontSize="small" />
            </Box>

            <Box sx={{ flex: 1, minWidth: 0, pt: 0.2 }}>
              <Typography
                variant="body2"
                sx={{ fontWeight: 600, color: 'text.primary', wordBreak: 'break-word' }}
              >
                {toast.message}
              </Typography>
              {toast.description ? (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    display: 'block',
                    mt: 0.35,
                    fontFamily: 'monospace',
                    wordBreak: 'break-all',
                  }}
                >
                  {toast.description}
                </Typography>
              ) : null}
            </Box>

            <IconButton
              size="small"
              aria-label="close"
              onClick={handleClose}
              sx={{ color: 'text.secondary', mt: -0.25, mr: -0.5, flexShrink: 0 }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>

          {hasActions ? (
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ mt: 1.25, pl: 5, flexWrap: 'wrap' }}
            >
              {toast.actions?.map((act) => (
                <Button
                  key={act.label}
                  size="small"
                  variant="outlined"
                  color="inherit"
                  sx={{
                    borderColor: 'divider',
                    color: 'text.primary',
                    bgcolor: 'action.hover',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    py: 0.25,
                    px: 1.25,
                    fontSize: '0.75rem',
                  }}
                  onClick={() => {
                    act.onClick();
                    handleClose();
                  }}
                >
                  {act.label}
                </Button>
              ))}
            </Stack>
          ) : null}
        </Paper>
      </Snackbar>
    </ToastContext.Provider>
  );
}
