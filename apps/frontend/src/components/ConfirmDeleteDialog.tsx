import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog } from './AppDialog.tsx';

interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  itemLabel?: string;
  description: string;
  warningNote?: string;
  confirmLabel?: string;
  confirmColor?: 'error' | 'warning';
  icon?: ReactNode;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

/**
 * Reusable confirmation modal for destructive or high-impact actions.
 */
export function ConfirmDeleteDialog({
  open,
  title,
  itemLabel,
  description,
  warningNote,
  confirmLabel,
  confirmColor = 'error',
  icon,
  onClose,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const { t } = useTranslation('common');
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (!submitting) {
      onClose();
    }
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const resolvedIcon = icon ?? <DeleteOutlineOutlinedIcon fontSize="small" />;

  return (
    <AppDialog
      open={open}
      title={title}
      maxWidth="xs"
      onClose={handleClose}
      actions={
        <>
          <Button onClick={handleClose} disabled={submitting}>
            {t('actions.cancel')}
          </Button>
          <Button
            variant="contained"
            color={confirmColor}
            startIcon={resolvedIcon}
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting ? t('actions.processing') : (confirmLabel ?? t('actions.delete'))}
          </Button>
        </>
      }
    >
      <Stack spacing={2}>
        {itemLabel ? (
          <Paper
            variant="outlined"
            sx={{
              px: 1.75,
              py: 1.25,
              borderRadius: 2,
              borderColor: `${confirmColor}.light`,
              bgcolor: 'action.hover',
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
            }}
          >
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 1.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: `${confirmColor}.main`,
                color: `${confirmColor}.contrastText`,
                flexShrink: 0,
              }}
            >
              {resolvedIcon}
            </Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
              {itemLabel}
            </Typography>
          </Paper>
        ) : null}

        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>

        {warningNote ? (
          <Alert severity="warning" variant="outlined">
            {warningNote}
          </Alert>
        ) : null}
      </Stack>
    </AppDialog>
  );
}
