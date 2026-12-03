import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type {
  MonthlyBillingPreviewLeaseRow,
  MonthlyBillingPreviewUtilityRow,
  UtilityBillingMode,
} from '@rent/shared-types';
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

interface UtilityEvaluation {
  amountCents: number;
  usageDelta: number | null;
  invalidReading: boolean;
}

interface LeaseBreakdown {
  utilitiesTotalCents: number;
  totalCents: number;
  hasInvalidReading: boolean;
  evaluations: Map<string, UtilityEvaluation>;
}

interface GenerateChargesDialogProps {
  open: boolean;
  periodMonth: string;
  buildingId?: string;
  onClose: () => void;
  onGenerated: () => Promise<void>;
}

const MODE_CHIP_COLORS: Record<UtilityBillingMode, 'default' | 'info' | 'warning'> = {
  FIXED: 'default',
  VARIABLE: 'info',
  METERED: 'warning',
};

function draftKey(leaseId: string, leaseUtilityConfigId: string) {
  return `${leaseId}:${leaseUtilityConfigId}`;
}

function evaluateUtilityDraft(
  util: MonthlyBillingPreviewUtilityRow,
  draft?: UtilityInputDraft,
): UtilityEvaluation {
  if (util.billingMode === 'FIXED') {
    return {
      amountCents: util.fixedAmountCents,
      usageDelta: null,
      invalidReading: false,
    };
  }

  if (util.billingMode === 'VARIABLE') {
    const val = draft?.amount !== undefined ? Number(draft.amount) : util.fixedAmountCents / 100;
    const amountCents = Number.isFinite(val) && val > 0 ? Math.round(val * 100) : 0;
    return {
      amountCents,
      usageDelta: null,
      invalidReading: false,
    };
  }

  const prevVal = Number(draft?.previousReading ?? util.lastMeterReading ?? 0);
  const currStr = draft?.currentReading ?? '';
  if (currStr === '') {
    return { amountCents: 0, usageDelta: null, invalidReading: false };
  }

  const currVal = Number(currStr);
  if (!Number.isFinite(currVal) || !Number.isFinite(prevVal)) {
    return { amountCents: 0, usageDelta: null, invalidReading: false };
  }

  if (currVal < prevVal) {
    return { amountCents: 0, usageDelta: null, invalidReading: true };
  }

  const usageDelta = Number((currVal - prevVal).toFixed(2));
  return {
    amountCents: Math.round((currVal - prevVal) * util.unitRateCents),
    usageDelta,
    invalidReading: false,
  };
}

function computeLeaseBreakdown(
  row: MonthlyBillingPreviewLeaseRow,
  drafts: Record<string, UtilityInputDraft>,
): LeaseBreakdown {
  const evaluations = new Map<string, UtilityEvaluation>();
  let utilitiesTotalCents = 0;
  let hasInvalidReading = false;

  for (const util of row.utilities) {
    const key = draftKey(row.leaseId, util.leaseUtilityConfigId);
    const evalResult = evaluateUtilityDraft(util, drafts[key]);
    evaluations.set(util.leaseUtilityConfigId, evalResult);
    utilitiesTotalCents += evalResult.amountCents;
    if (evalResult.invalidReading) {
      hasInvalidReading = true;
    }
  }

  return {
    utilitiesTotalCents,
    totalCents: row.baseRentCents + row.vatCents - row.withholdingCents + utilitiesTotalCents,
    hasInvalidReading,
    evaluations,
  };
}

function SummaryMetric({
  label,
  value,
  tone = 'text.primary',
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{ fontWeight: 700, color: tone, fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </Typography>
    </Box>
  );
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

  const breakdowns = useMemo(
    () =>
      new Map<string, LeaseBreakdown>(
        rows.map((row) => [row.leaseId, computeLeaseBreakdown(row, drafts)]),
      ),
    [drafts, rows],
  );

  const unbilledRows = rows.filter((row) => !row.alreadyGenerated);
  const unbilledCount = unbilledRows.length;
  const alreadyBilledCount = rows.length - unbilledCount;
  const hasInvalidReading = unbilledRows.some(
    (row) => breakdowns.get(row.leaseId)?.hasInvalidReading,
  );
  const totalBatchCents = unbilledRows.reduce(
    (sum, row) => sum + (breakdowns.get(row.leaseId)?.totalCents ?? 0),
    0,
  );

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const overrides: Array<{ leaseId: string; items: GenerateChargeUtilityOverrideInput[] }> = [];

      for (const row of unbilledRows) {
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

        {!previewQuery.isLoading && rows.length > 0 ? (
          <Paper
            variant="outlined"
            sx={{
              px: 2,
              py: 1.25,
              borderRadius: 2,
              bgcolor: 'action.hover',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1.5,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={t('finance:generate.leasesToBillCount', { count: unbilledCount })}
              />
              {alreadyBilledCount > 0 ? (
                <Chip
                  size="small"
                  color="success"
                  variant="outlined"
                  label={t('finance:generate.alreadyGeneratedCount', { count: alreadyBilledCount })}
                />
              ) : null}
            </Stack>
            {unbilledCount > 0 ? (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
                <Typography variant="caption" color="text.secondary">
                  {t('finance:generate.batchTotalLabel')}:
                </Typography>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatMoney(totalBatchCents)}
                </Typography>
              </Stack>
            ) : null}
          </Paper>
        ) : null}

        {hasInvalidReading ? (
          <Alert severity="error" variant="outlined">
            {t('finance:generate.invalidReadingsBanner')}
          </Alert>
        ) : null}

        {previewQuery.isLoading ? (
          <LoadingState message={t('finance:generate.loadingPreview', { periodMonth })} />
        ) : rows.length === 0 ? (
          <Alert severity="info" variant="outlined">
            {t('finance:generate.noActiveLeases', { periodMonth })}
          </Alert>
        ) : (
          <Stack spacing={2}>
            {rows.map((row) => {
              const breakdown = breakdowns.get(row.leaseId) ?? computeLeaseBreakdown(row, drafts);
              return (
                <Paper
                  key={row.leaseId}
                  variant="outlined"
                  sx={{
                    borderRadius: 2,
                    overflow: 'hidden',
                    opacity: row.alreadyGenerated ? 0.7 : 1,
                  }}
                >
                  {/* Lease Header */}
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    sx={{
                      px: 2,
                      py: 1.5,
                      justifyContent: 'space-between',
                      alignItems: { sm: 'center' },
                      borderBottom: row.alreadyGenerated ? 'none' : '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <Chip
                        size="small"
                        variant="outlined"
                        label={t('finance:generate.roomLabel', { roomNumber: row.roomNumber })}
                      />
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        {row.leaseNumber} — {row.tenantName}
                      </Typography>
                    </Stack>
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
                        label={`${t('finance:generate.estimatedTotalLabel')}: ${formatMoney(breakdown.totalCents)}`}
                        sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                      />
                    )}
                  </Stack>

                  {!row.alreadyGenerated ? (
                    <>
                      {/* Fixed Base Rent, Tax & Utilities Summary Strip */}
                      <Box
                        sx={{
                          px: 2,
                          py: 1.25,
                          bgcolor: 'action.hover',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                          display: 'grid',
                          gridTemplateColumns: {
                            xs: 'repeat(2, minmax(0, 1fr))',
                            sm: 'repeat(auto-fit, minmax(125px, 1fr))',
                          },
                          gap: 1.5,
                        }}
                      >
                        <SummaryMetric
                          label={t('finance:generate.baseRentLabel')}
                          value={formatMoney(row.baseRentCents)}
                        />
                        {row.vatCents > 0 ? (
                          <SummaryMetric
                            label={t('finance:generate.vatLabel')}
                            value={`+${formatMoney(row.vatCents)}`}
                          />
                        ) : null}
                        {row.withholdingCents > 0 ? (
                          <SummaryMetric
                            label={t('finance:generate.withholdingLabel')}
                            value={`-${formatMoney(row.withholdingCents)}`}
                            tone="warning.main"
                          />
                        ) : null}
                        <SummaryMetric
                          label={t('finance:generate.utilitiesSubtotalLabel')}
                          value={`+${formatMoney(breakdown.utilitiesTotalCents)}`}
                          tone="primary.main"
                        />
                      </Box>

                      {row.utilities.length === 0 ? (
                        <Box sx={{ px: 2, py: 1.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            {t('finance:generate.noUtilitiesConfigured')}
                          </Typography>
                        </Box>
                      ) : (
                        <Box>
                          {/* Aligned Column Headers */}
                          <Box
                            sx={{
                              display: { xs: 'none', sm: 'block' },
                              px: 2,
                              py: 0.875,
                              borderBottom: '1px solid',
                              borderColor: 'divider',
                            }}
                          >
                            <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                              <Grid size={{ sm: 4 }}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontWeight: 700, textTransform: 'uppercase' }}
                                >
                                  {t('finance:generate.chargeHeaderLabel')}
                                </Typography>
                              </Grid>
                              <Grid size={{ sm: 6 }}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontWeight: 700, textTransform: 'uppercase' }}
                                >
                                  {t('finance:generate.inputHeaderLabel')}
                                </Typography>
                              </Grid>
                              <Grid size={{ sm: 2 }}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    textAlign: 'right',
                                    display: 'block',
                                  }}
                                >
                                  {t('finance:generate.amountHeaderLabel')}
                                </Typography>
                              </Grid>
                            </Grid>
                          </Box>

                          {/* Aligned Utility Rows */}
                          <Stack divider={<Divider flexItem />}>
                            {row.utilities.map((util) => {
                              const key = draftKey(row.leaseId, util.leaseUtilityConfigId);
                              const draft = drafts[key] ?? {};
                              const evalResult =
                                breakdown.evaluations.get(util.leaseUtilityConfigId) ??
                                evaluateUtilityDraft(util, draft);

                              return (
                                <Grid
                                  key={key}
                                  container
                                  spacing={1.5}
                                  sx={{ px: 2, py: 1.5, alignItems: 'center' }}
                                >
                                  {/* Column 1: Utility Name + Billing Mode + Rate */}
                                  <Grid size={{ xs: 12, sm: 4 }} sx={{ minWidth: 0 }}>
                                    <Stack
                                      direction="row"
                                      spacing={0.75}
                                      sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                                    >
                                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                        {util.name}
                                      </Typography>
                                      <Chip
                                        size="small"
                                        color={MODE_CHIP_COLORS[util.billingMode]}
                                        variant="outlined"
                                        label={t(`buildings:utilities.modes.${util.billingMode}`)}
                                      />
                                    </Stack>
                                    {util.billingMode === 'METERED' ? (
                                      <Typography
                                        variant="caption"
                                        color="text.secondary"
                                        sx={{ display: 'block', mt: 0.25 }}
                                      >
                                        {t('finance:generate.ratePerUnit', {
                                          rate: formatMoney(util.unitRateCents),
                                          unit: util.unitLabel || 'unit',
                                        })}
                                      </Typography>
                                    ) : null}
                                  </Grid>

                                  {/* Column 2: Mode-Specific Structured Input or Auto Note */}
                                  <Grid size={{ xs: 12, sm: 6 }} sx={{ minWidth: 0 }}>
                                    {util.billingMode === 'FIXED' ? (
                                      <Typography variant="caption" color="text.secondary">
                                        {t('finance:generate.fixedAutoNote')}
                                      </Typography>
                                    ) : util.billingMode === 'VARIABLE' ? (
                                      <Grid container spacing={1.25} sx={{ alignItems: 'center' }}>
                                        <Grid size={{ xs: 12, sm: 7 }}>
                                          <TextField
                                            fullWidth
                                            size="small"
                                            type="number"
                                            placeholder="0.00"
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
                                            slotProps={{
                                              inputLabel: { shrink: true },
                                              htmlInput: { min: 0, step: 0.01 },
                                              input: {
                                                endAdornment: (
                                                  <InputAdornment position="end">
                                                    ETB
                                                  </InputAdornment>
                                                ),
                                              },
                                            }}
                                          />
                                        </Grid>
                                        <Grid size={{ xs: 12, sm: 5 }}>
                                          <Typography variant="caption" color="text.secondary">
                                            {t('finance:generate.variableInputHint')}
                                          </Typography>
                                        </Grid>
                                      </Grid>
                                    ) : (
                                      <Grid container spacing={1.25} sx={{ alignItems: 'center' }}>
                                        <Grid size={{ xs: 6, sm: 5 }}>
                                          <TextField
                                            fullWidth
                                            size="small"
                                            type="number"
                                            label={t('finance:generate.previousReadingLabel')}
                                            value={
                                              draft.previousReading ??
                                              String(util.lastMeterReading ?? 0)
                                            }
                                            onChange={(e) =>
                                              setDrafts((prev) => ({
                                                ...prev,
                                                [key]: {
                                                  ...prev[key],
                                                  previousReading: e.target.value,
                                                },
                                              }))
                                            }
                                            slotProps={{
                                              inputLabel: { shrink: true },
                                              htmlInput: { min: 0, step: 0.01 },
                                              input: util.unitLabel
                                                ? {
                                                    endAdornment: (
                                                      <InputAdornment position="end">
                                                        {util.unitLabel}
                                                      </InputAdornment>
                                                    ),
                                                  }
                                                : undefined,
                                            }}
                                          />
                                        </Grid>
                                        <Grid size={{ xs: 6, sm: 5 }}>
                                          <TextField
                                            fullWidth
                                            size="small"
                                            type="number"
                                            placeholder="0"
                                            error={evalResult.invalidReading}
                                            helperText={
                                              evalResult.invalidReading
                                                ? t('finance:generate.invalidReadingError')
                                                : undefined
                                            }
                                            label={t('finance:generate.currentReadingLabel')}
                                            value={draft.currentReading ?? ''}
                                            onChange={(e) =>
                                              setDrafts((prev) => ({
                                                ...prev,
                                                [key]: {
                                                  ...prev[key],
                                                  currentReading: e.target.value,
                                                },
                                              }))
                                            }
                                            slotProps={{
                                              inputLabel: { shrink: true },
                                              htmlInput: { min: 0, step: 0.01 },
                                              input: util.unitLabel
                                                ? {
                                                    endAdornment: (
                                                      <InputAdornment position="end">
                                                        {util.unitLabel}
                                                      </InputAdornment>
                                                    ),
                                                  }
                                                : undefined,
                                            }}
                                          />
                                        </Grid>
                                        <Grid size={{ xs: 12, sm: 2 }}>
                                          <Typography
                                            variant="caption"
                                            color={
                                              evalResult.invalidReading
                                                ? 'error.main'
                                                : 'text.secondary'
                                            }
                                            sx={{
                                              display: 'block',
                                              fontVariantNumeric: 'tabular-nums',
                                              textAlign: { sm: 'right' },
                                            }}
                                          >
                                            {evalResult.usageDelta !== null
                                              ? `${evalResult.usageDelta} ${util.unitLabel ?? ''}`.trim()
                                              : '—'}
                                          </Typography>
                                        </Grid>
                                      </Grid>
                                    )}
                                  </Grid>

                                  {/* Column 3: Unified Right-Aligned Row Amount */}
                                  <Grid size={{ xs: 12, sm: 2 }} sx={{ minWidth: 0 }}>
                                    <Typography
                                      variant="body2"
                                      color={
                                        evalResult.amountCents > 0
                                          ? 'text.primary'
                                          : 'text.disabled'
                                      }
                                      sx={{
                                        fontWeight: 700,
                                        textAlign: { sm: 'right' },
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {formatMoney(evalResult.amountCents)}
                                    </Typography>
                                  </Grid>
                                </Grid>
                              );
                            })}
                          </Stack>
                        </Box>
                      )}
                    </>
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
