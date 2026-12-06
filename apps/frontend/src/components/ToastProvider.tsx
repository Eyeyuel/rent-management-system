import CloseIcon from '@mui/icons-material/Close';
import { Alert, type AlertColor, Button, IconButton, Snackbar, Stack } from '@mui/material';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { type ToastAction, ToastContext, type ToastOptions } from './toast-context.ts';

interface ToastState {
  open: boolean;
  message: string;
  severity: AlertColor;
  actions?: ToastAction[];
  durationMs?: number;
}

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

  const autoHideDuration =
    toast.durationMs ?? (toast.actions && toast.actions.length > 0 ? 6500 : 4000);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Snackbar
        open={toast.open}
        autoHideDuration={autoHideDuration}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={handleClose}
          severity={toast.severity}
          variant="filled"
          action={
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              {toast.actions?.map((act) => (
                <Button
                  key={act.label}
                  color="inherit"
                  size="small"
                  sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                  onClick={() => {
                    act.onClick();
                    handleClose();
                  }}
                >
                  {act.label}
                </Button>
              ))}
              <IconButton size="small" color="inherit" aria-label="close" onClick={handleClose}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          }
          sx={{ width: '100%' }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
}
