import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { MonthlyBillingPreviewLeaseRow } from '@rent/shared-types';
import type { GenerateChargeUtilityOverrideInput } from '@rent/shared-validation';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog, LoadingState, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { queryKeys } from '../../services/query-keys.ts';

interface UtilityInputDraft {
  amount?: string;
  previousReading?: string;
  currentReading?: string;
}

interface GenerateChargesDialogProps {
  open: boolean;
  periodMonth: string;
  buildingId?: string;
  onClose: () => void;
  onGenerated: () => Promise<void>;
}

function draftKey(leaseId: string, leaseUtilityConfigId: string) {
  return `${leaseId}:${leaseUtilityConfigId}`;
}

export function GenerateChargesDialog({
  open,
  periodMonth,
  buildingId,
  onClose,
  onGenerated,
}: GenerateChargesDialogProps) {
  if (!open) return null;
  return (
    <GenerateChargesDialogContent
      key={`${periodMonth}:${buildingId ?? ''}`}
      periodMonth={periodMonth}
      buildingId={buildingId}
      onClose={onClose}
      onGenerated={onGenerated}
    />
  );
}

function GenerateChargesDialogContent({
  periodMonth,
  buildingId,
  onClose,
  onGenerated,
}: Omit<GenerateChargesDialogProps, 'open'>) {
  const { t } = useTranslation(['finance', 'buildings', 'common']);
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, UtilityInputDraft>>({});
  const [submitting, setSubmitting] = useState(false);

  const previewQuery = useQuery({
    queryKey: queryKeys.monthlyBillingPreview(periodMonth, buildingId),
    queryFn: () => financeService.previewCharges(periodMonth, buildingId),
    enabled: /^\d{4}-\d{2}$/.test(periodMonth),
  });

  const rows = useMemo(() => previewQuery.data ?? [], [previewQuery.data]);
  const unbilledCount = rows.filter((row) => !row.alreadyGenerated).length;

  const hasInvalidReading = useMemo(() => {
    for (const row of rows) {
      if (row.alreadyGenerated) continue;
      for (const util of row.utilities) {
        if (util.billingMode !== 'METERED') continue;
        const d = drafts[draftKey(row.leaseId, util.leaseUtilityConfigId)];
        if (d?.currentReading !== undefined && d.currentReading !== '') {
          const prev = Number(d.previousReading ?? util.lastMeterReading ?? 0);
          const curr = Number(d.currentReading);
          if (Number.isFinite(curr) && Number.isFinite(prev) && curr < prev) {
            return true;
          }
        }
      }
    }
    return false;
  }, [drafts, rows]);

  const computeRowEstimate = (row: MonthlyBillingPreviewLeaseRow): number => {
    let utilitiesTotalCents = 0;
    for (const util of row.utilities) {
      const d = drafts[draftKey(row.leaseId, util.leaseUtilityConfigId)];
      if (util.billingMode === 'FIXED') {
        utilitiesTotalCents += util.fixedAmountCents;
      } else if (util.billingMode === 'VARIABLE') {
        const val = d?.amount !== undefined ? Number(d.amount) : util.fixedAmountCents / 100;
        if (Number.isFinite(val) && val > 0) {
          utilitiesTotalCents += Math.round(val * 100);
        }
      } else if (util.billingMode === 'METERED') {
        const prev = Number(d?.previousReading ?? util.lastMeterReading ?? 0);
        const currStr = d?.currentReading ?? '';
        if (currStr !== '') {
          const curr = Number(currStr);
          if (Number.isFinite(curr) && Number.isFinite(prev) && curr >= prev) {
            utilitiesTotalCents += Math.round((curr - prev) * util.unitRateCents);
          }
        }
      }
    }
    return row.baseRentCents + row.vatCents - row.withholdingCents + utilitiesTotalCents;
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const overrides: Array<{ leaseId: string; items: GenerateChargeUtilityOverrideInput[] }> = [];

      for (const row of rows) {
        if (row.alreadyGenerated) continue;
        const items: GenerateChargeUtilityOverrideInput[] = [];
        for (const util of row.utilities) {
          const d = drafts[draftKey(row.leaseId, util.leaseUtilityConfigId)];
          if (util.billingMode === 'VARIABLE') {
            const val = d?.amount !== undefined ? Number(d.amount) : util.fixedAmountCents / 100;
            if (Number.isFinite(val) && val > 0) {
              items.push({
                leaseUtilityConfigId: util.leaseUtilityConfigId,
                label: util.name,
                lineType: util.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
                amount: val,
              });
            }
          } else if (util.billingMode === 'METERED' && d?.currentReading) {
            const prev = Number(d.previousReading ?? util.lastMeterReading ?? 0);
            const curr = Number(d.currentReading);
            if (Number.isFinite(curr) && Number.isFinite(prev) && curr >= prev) {
              items.push({
                leaseUtilityConfigId: util.leaseUtilityConfigId,
                label: util.name,
                lineType: util.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
                previousReading: prev,
                currentReading: curr,
                unitRate: util.unitRateCents / 100,
              });
            }
          }
        }
        if (items.length > 0) {
          overrides.push({ leaseId: row.leaseId, items });
        }
      }

      const res = await financeService.generateCharges({
        periodMonth,
        buildingId,
        overrides: overrides.length > 0 ? overrides : undefined,
      });
      showToast(
        t('finance:toasts.generatedCharges', {
          createdCount: res.createdCount,
          periodMonth,
          skippedCount: res.skippedCount,
        }),
        'success',
      );
      onClose();
      await onGenerated();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('finance:toasts.generateChargesError'),
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppDialog
      open
      onClose={onClose}
      maxWidth="md"
      title={t('finance:generate.title', { periodMonth })}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={submitting}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleConfirm()}
            disabled={
              submitting || previewQuery.isLoading || unbilledCount === 0 || hasInvalidReading
            }
          >
            {submitting ? t('common:actions.saving') : t('finance:generate.confirmGenerate')}
          </Button>
        </>
      }
    >
      <Stack spacing={2} sx={{ mt: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          {t('finance:generate.subtitle')}
        </Typography>

        {previewQuery.isLoading ? (
          <LoadingState message={t('finance:generate.loadingPreview', { periodMonth })} />
        ) : rows.length === 0 ? (
          <Alert severity="info" variant="outlined">
            {t('finance:generate.noActiveLeases', { periodMonth })}
          </Alert>
        ) : (
          <Stack spacing={1.5}>
            {rows.map((row) => {
              const estimateCents = computeRowEstimate(row);
              return (
                <Paper
                  key={row.leaseId}
                  variant="outlined"
                  sx={{ p: 2, opacity: row.alreadyGenerated ? 0.65 : 1 }}
                >
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}
                  >
                    <Box>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                        {row.leaseNumber} — {row.tenantName}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Room {row.roomNumber} • {t('finance:generate.baseRentLabel')}:{' '}
                        {formatMoney(row.baseRentCents)}
                        {row.vatCents > 0
                          ? ` • ${t('finance:generate.vatLabel')}: +${formatMoney(row.vatCents)}`
                          : ''}
                        {row.withholdingCents > 0
                          ? ` • ${t('finance:generate.withholdingLabel')}: -${formatMoney(row.withholdingCents)}`
                          : ''}
                      </Typography>
                    </Box>
                    {row.alreadyGenerated ? (
                      <Chip
                        size="small"
                        color="success"
                        label={t('finance:generate.alreadyBilledBadge')}
                      />
                    ) : (
                      <Chip
                        size="small"
                        color="primary"
                        variant="outlined"
                        label={`${t('finance:generate.estimatedTotalLabel')}: ${formatMoney(estimateCents)}`}
                      />
                    )}
                  </Stack>

                  {!row.alreadyGenerated ? (
                    row.utilities.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        {t('finance:generate.noUtilitiesConfigured')}
                      </Typography>
                    ) : (
                      <>
                        <Divider sx={{ my: 1 }} />
                        <Stack spacing={1.25}>
                          {row.utilities.map((util) => {
                            const key = draftKey(row.leaseId, util.leaseUtilityConfigId);
                            const draft = drafts[key] ?? {};
                            if (util.billingMode === 'FIXED') {
                              return (
                                <Stack
                                  key={key}
                                  direction="row"
                                  sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                                >
                                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                    <Typography variant="body2">{util.name}</Typography>
                                    <Chip
                                      size="small"
                                      variant="outlined"
                                      label={t('buildings:utilities.modes.FIXED')}
                                    />
                                  </Stack>
                                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    {formatMoney(util.fixedAmountCents)}
                                  </Typography>
                                </Stack>
                              );
                            }

                            if (util.billingMode === 'VARIABLE') {
                              return (
                                <Grid
                                  key={key}
                                  container
                                  spacing={1.5}
                                  sx={{ alignItems: 'center' }}
                                >
                                  <Grid size={{ xs: 12, sm: 6 }}>
                                    <Stack
                                      direction="row"
                                      spacing={1}
                                      sx={{ alignItems: 'center' }}
                                    >
                                      <Typography variant="body2">{util.name}</Typography>
                                      <Chip
                                        size="small"
                                        color="info"
                                        variant="outlined"
                                        label={t('buildings:utilities.modes.VARIABLE')}
                                      />
                                    </Stack>
                                  </Grid>
                                  <Grid size={{ xs: 12, sm: 6 }}>
                                    <TextField
                                      fullWidth
                                      size="small"
                                      type="number"
                                      label={t('finance:generate.variableAmountLabel')}
                                      value={
                                        draft.amount ??
                                        (util.fixedAmountCents > 0
                                          ? String(util.fixedAmountCents / 100)
                                          : '')
                                      }
                                      onChange={(e) =>
                                        setDrafts((prev) => ({
                                          ...prev,
                                          [key]: { ...prev[key], amount: e.target.value },
                                        }))
                                      }
                                      slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                                    />
                                  </Grid>
                                </Grid>
                              );
                            }

                            const prevVal = Number(
                              draft.previousReading ?? util.lastMeterReading ?? 0,
                            );
                            const currStr = draft.currentReading ?? '';
                            const currVal = currStr === '' ? null : Number(currStr);
                            const invalidReading = currVal !== null && currVal < prevVal;
                            const computedCents =
                              currVal !== null && !invalidReading
                                ? Math.round((currVal - prevVal) * util.unitRateCents)
                                : 0;

                            return (
                              <Grid key={key} container spacing={1.5} sx={{ alignItems: 'center' }}>
                                <Grid size={{ xs: 12, sm: 4 }}>
                                  <Typography variant="body2">{util.name}</Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {t('finance:generate.ratePerUnit', {
                                      rate: formatMoney(util.unitRateCents),
                                      unit: util.unitLabel || 'unit',
                                    })}
                                  </Typography>
                                </Grid>
                                <Grid size={{ xs: 6, sm: 3 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label={t('finance:generate.previousReadingLabel')}
                                    value={
                                      draft.previousReading ?? String(util.lastMeterReading ?? 0)
                                    }
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [key]: { ...prev[key], previousReading: e.target.value },
                                      }))
                                    }
                                    slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                                  />
                                </Grid>
                                <Grid size={{ xs: 6, sm: 3 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    error={invalidReading}
                                    label={t('finance:generate.currentReadingLabel')}
                                    value={currStr}
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [key]: { ...prev[key], currentReading: e.target.value },
                                      }))
                                    }
                                    slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                                  />
                                </Grid>
                                <Grid size={{ xs: 12, sm: 2 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontWeight: 600, textAlign: { sm: 'right' } }}
                                  >
                                    {formatMoney(computedCents)}
                                  </Typography>
                                </Grid>
                              </Grid>
                            );
                          })}
                        </Stack>
                      </>
                    )
                  ) : null}
                </Paper>
              );
            })}
          </Stack>
        )}
      </Stack>
    </AppDialog>
  );
}
