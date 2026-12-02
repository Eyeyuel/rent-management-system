import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import type { OverdueChargePromptRecord } from '@rent/shared-types';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { invalidateFinanceGraph } from '../../services/query-keys.ts';

interface LateFeeDecisionDialogProps {
  prompt: OverdueChargePromptRecord | null;
  onClose: () => void;
  onCompleted?: () => Promise<void>;
}

export function LateFeeDecisionDialog({
  prompt,
  onClose,
  onCompleted,
}: LateFeeDecisionDialogProps) {
  if (!prompt) return null;
  return (
    <LateFeeDecisionDialogContent
      key={prompt.chargeId}
      prompt={prompt}
      onClose={onClose}
      onCompleted={onCompleted}
    />
  );
}

function LateFeeDecisionDialogContent({
  prompt,
  onClose,
  onCompleted,
}: {
  prompt: OverdueChargePromptRecord;
  onClose: () => void;
  onCompleted?: () => Promise<void>;
}) {
  const { t } = useTranslation(['finance', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parsedAmount = Number(amount);
  const canApply = Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handleApply = async () => {
    if (!canApply) return;
    setSubmitting(true);
    try {
      await financeService.applyLateFee(prompt.chargeId, {
        amount: parsedAmount,
        reason: reason.trim() || undefined,
      });
      showToast(t('finance:toasts.lateFeeApplied'), 'success');
      await invalidateFinanceGraph(queryClient);
      await onCompleted?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('finance:toasts.lateFeeError'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setSubmitting(true);
    try {
      await financeService.skipLateFee(prompt.chargeId, {
        reason: reason.trim() || undefined,
      });
      showToast(t('finance:toasts.lateFeeSkipped'), 'success');
      await invalidateFinanceGraph(queryClient);
      await onCompleted?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('finance:toasts.lateFeeError'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppDialog
      open={Boolean(prompt)}
      onClose={onClose}
      maxWidth="sm"
      title={t('finance:lateFeeModal.title')}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={submitting}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            onClick={() => void handleSkip()}
            variant="outlined"
            color="inherit"
            disabled={submitting}
          >
            {t('finance:lateFeeModal.skipButton')}
          </Button>
          <Button
            onClick={() => void handleApply()}
            variant="contained"
            color="warning"
            disabled={!canApply || submitting}
          >
            {t('finance:lateFeeModal.applyButton')}
          </Button>
        </>
      }
    >
      <Stack spacing={2} sx={{ mt: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          {t('finance:lateFeeModal.subtitle', {
            leaseNumber: prompt.leaseNumber,
            tenantName: prompt.tenantName,
            periodMonth: prompt.periodMonth,
          })}
        </Typography>
        <Alert severity="warning" variant="outlined">
          {t('finance:lateFeeModal.overdueBanner', {
            days: prompt.daysOverdue,
            outstanding: formatMoney(prompt.outstandingCents),
          })}
        </Alert>
        <TextField
          fullWidth
          type="number"
          label={t('finance:lateFeeModal.amountLabel')}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
          autoFocus
        />
        <TextField
          fullWidth
          multiline
          minRows={2}
          label={t('finance:lateFeeModal.reasonLabel')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Typography variant="caption" color="text.secondary">
          {t('finance:lateFeeModal.noVatOnFeeNote')}
        </Typography>
      </Stack>
    </AppDialog>
  );
}
