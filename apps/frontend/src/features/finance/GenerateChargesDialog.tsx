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
  unitRate?: string;
  amount?: string;
}

interface UtilityEvaluation {
  amountCents: number;
  effectiveRateCents: number | null;
  invalidInput: boolean;
  missingArea: boolean;
}

interface LeaseBreakdown {
  utilitiesTotalCents: number;
  totalCents: number;
  hasInvalidInput: boolean;
  evaluations: Map<string, UtilityEvaluation>;
}

interface GenerateChargesDialogProps {
  open: boolean;
  periodMonth: string;
  buildingId?: string;
  onClose: () => void;
  onGenerated: () => Promise<void>;
}

const MODE_CHIP_COLORS: Record<UtilityBillingMode, 'default' | 'info'> = {
  FIXED: 'default',
  PER_SQM: 'info',
};

function draftKey(leaseId: string, leaseUtilityConfigId: string) {
  return `${leaseId}:${leaseUtilityConfigId}`;
}

function evaluateUtilityDraft(
  util: MonthlyBillingPreviewUtilityRow,
  roomSizeSqm: number | null,
  draft?: UtilityInputDraft,
): UtilityEvaluation {
  if (util.billingMode === 'FIXED') {
    return {
      amountCents: util.fixedAmountCents,
      effectiveRateCents: null,
      invalidInput: false,
      missingArea: false,
    };
  }

  const hasArea = roomSizeSqm !== null && roomSizeSqm > 0;
  if (hasArea) {
    const rateStr = draft?.unitRate ?? String(util.unitRateCents / 100);
    if (rateStr.trim() === '') {
      return {
        amountCents: 0,
        effectiveRateCents: 0,
        invalidInput: false,
        missingArea: false,
      };
    }
    const rateVal = Number(rateStr);
    if (!Number.isFinite(rateVal) || rateVal < 0) {
      return {
        amountCents: 0,
        effectiveRateCents: null,
        invalidInput: true,
        missingArea: false,
      };
    }
    const effectiveRateCents = Math.round(rateVal * 100);
    return {
      amountCents: Math.round(roomSizeSqm * effectiveRateCents),
      effectiveRateCents,
      invalidInput: false,
      missingArea: false,
    };
  }

  const amountStr = draft?.amount ?? '';
  if (amountStr.trim() === '') {
    return {
      amountCents: 0,
      effectiveRateCents: null,
      invalidInput: false,
      missingArea: true,
    };
  }
  const amountVal = Number(amountStr);
  if (!Number.isFinite(amountVal) || amountVal < 0) {
    return {
      amountCents: 0,
      effectiveRateCents: null,
      invalidInput: true,
      missingArea: true,
    };
  }
  return {
    amountCents: Math.round(amountVal * 100),
    effectiveRateCents: null,
    invalidInput: false,
    missingArea: true,
  };
}

function computeLeaseBreakdown(
  row: MonthlyBillingPreviewLeaseRow,
  drafts: Record<string, UtilityInputDraft>,
): LeaseBreakdown {
  const evaluations = new Map<string, UtilityEvaluation>();
  let utilitiesTotalCents = 0;
  let hasInvalidInput = false;

  for (const util of row.utilities) {
    const key = draftKey(row.leaseId, util.leaseUtilityConfigId);
    const evalResult = evaluateUtilityDraft(util, row.roomSizeSqm, drafts[key]);
    evaluations.set(util.leaseUtilityConfigId, evalResult);
    utilitiesTotalCents += evalResult.amountCents;
    if (evalResult.invalidInput) {
      hasInvalidInput = true;
    }
  }

  return {
    utilitiesTotalCents,
    totalCents: row.baseRentCents + row.vatCents - row.withholdingCents + utilitiesTotalCents,
    hasInvalidInput,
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
  const [quickRates, setQuickRates] = useState<Record<string, string>>({});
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

  const unbilledRows = useMemo(() => rows.filter((row) => !row.alreadyGenerated), [rows]);
  const unbilledCount = unbilledRows.length;
  const alreadyBilledCount = rows.length - unbilledCount;
  const hasInvalidInput = unbilledRows.some((row) => breakdowns.get(row.leaseId)?.hasInvalidInput);
  const totalBatchCents = unbilledRows.reduce(
    (sum, row) => sum + (breakdowns.get(row.leaseId)?.totalCents ?? 0),
    0,
  );

  const uniquePerSqmUtilities = useMemo(() => {
    const map = new Map<string, { key: string; name: string; defaultRate: string }>();
    for (const row of unbilledRows) {
      for (const util of row.utilities) {
        if (util.billingMode !== 'PER_SQM') continue;
        const normalizedKey = util.name.trim().toLowerCase();
        if (!map.has(normalizedKey)) {
          map.set(normalizedKey, {
            key: normalizedKey,
            name: util.name,
            defaultRate: String(util.unitRateCents / 100),
          });
        }
      }
    }
    return Array.from(map.values());
  }, [unbilledRows]);

  const applyQuickRate = (normalizedKey: string, rateValue: string) => {
    const parsed = Number(rateValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    setDrafts((prev) => {
      const next = { ...prev };
      for (const row of unbilledRows) {
        if (row.roomSizeSqm === null || row.roomSizeSqm <= 0) continue;
        for (const util of row.utilities) {
          if (util.billingMode === 'PER_SQM' && util.name.trim().toLowerCase() === normalizedKey) {
            const key = draftKey(row.leaseId, util.leaseUtilityConfigId);
            next[key] = { ...next[key], unitRate: rateValue };
          }
        }
      }
      return next;
    });
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const overrides: Array<{ leaseId: string; items: GenerateChargeUtilityOverrideInput[] }> = [];

      for (const row of unbilledRows) {
        const items: GenerateChargeUtilityOverrideInput[] = [];
        for (const util of row.utilities) {
          if (util.billingMode !== 'PER_SQM') continue;
          const d = drafts[draftKey(row.leaseId, util.leaseUtilityConfigId)];
          const evalResult = evaluateUtilityDraft(util, row.roomSizeSqm, d);
          const lineType = util.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY';

          if (row.roomSizeSqm !== null && row.roomSizeSqm > 0) {
            if (d?.unitRate !== undefined && evalResult.effectiveRateCents !== null) {
              items.push({
                leaseUtilityConfigId: util.leaseUtilityConfigId,
                label: util.name,
                lineType,
                unitRate: evalResult.effectiveRateCents / 100,
              });
            }
          } else if (evalResult.amountCents > 0) {
            items.push({
              leaseUtilityConfigId: util.leaseUtilityConfigId,
              label: util.name,
              lineType,
              amount: evalResult.amountCents / 100,
            });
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
              submitting || previewQuery.isLoading || unbilledCount === 0 || hasInvalidInput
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

        {!previewQuery.isLoading && uniquePerSqmUtilities.length > 0 ? (
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Stack spacing={1.25}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  {t('finance:generate.quickRatesTitle')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('finance:generate.quickRatesHint')}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {uniquePerSqmUtilities.map((item) => {
                  const val = quickRates[item.key] ?? item.defaultRate;
                  const numericVal = Number(val);
                  const valid = val.trim() !== '' && Number.isFinite(numericVal) && numericVal >= 0;
                  return (
                    <Stack
                      key={item.key}
                      direction="row"
                      spacing={0.75}
                      sx={{ alignItems: 'center' }}
                    >
                      <TextField
                        size="small"
                        type="number"
                        label={item.name}
                        value={val}
                        onChange={(e) =>
                          setQuickRates((prev) => ({ ...prev, [item.key]: e.target.value }))
                        }
                        slotProps={{
                          inputLabel: { shrink: true },
                          htmlInput: { min: 0, step: 0.01 },
                          input: {
                            endAdornment: <InputAdornment position="end">ETB/m²</InputAdornment>,
                          },
                        }}
                        sx={{ width: 190 }}
                      />
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={!valid}
                        onClick={() => applyQuickRate(item.key, val)}
                      >
                        {t('finance:generate.applyRateButton')}
                      </Button>
                    </Stack>
                  );
                })}
              </Stack>
            </Stack>
          </Paper>
        ) : null}

        {hasInvalidInput ? (
          <Alert severity="error" variant="outlined">
            {t('finance:generate.invalidRatesBanner')}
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
                      {row.roomSizeSqm !== null && row.roomSizeSqm > 0 ? (
                        <Chip
                          size="small"
                          color="info"
                          variant="outlined"
                          label={t('finance:generate.roomAreaBadge', { size: row.roomSizeSqm })}
                        />
                      ) : null}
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
                              py: 0.75,
                              borderBottom: '1px solid',
                              borderColor: 'divider',
                              bgcolor: 'background.default',
                            }}
                          >
                            <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                              <Grid size={{ sm: 4 }}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontWeight: 600 }}
                                >
                                  {t('finance:generate.chargeHeaderLabel')}
                                </Typography>
                              </Grid>
                              <Grid size={{ sm: 6 }}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontWeight: 600 }}
                                >
                                  {t('finance:generate.inputHeaderLabel')}
                                </Typography>
                              </Grid>
                              <Grid size={{ sm: 2 }}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontWeight: 600, display: 'block', textAlign: 'right' }}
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
                                evaluateUtilityDraft(util, row.roomSizeSqm, draft);

                              return (
                                <Grid
                                  key={key}
                                  container
                                  spacing={1.5}
                                  sx={{ px: 2, py: 1.5, alignItems: 'center' }}
                                >
                                  {/* Column 1: Utility Name + Billing Mode */}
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
                                  </Grid>

                                  {/* Column 2: Mode-Specific Structured Input or Auto Note */}
                                  <Grid size={{ xs: 12, sm: 6 }} sx={{ minWidth: 0 }}>
                                    {util.billingMode === 'FIXED' ? (
                                      <Typography variant="caption" color="text.secondary">
                                        {t('finance:generate.fixedAutoNote')}
                                      </Typography>
                                    ) : row.roomSizeSqm !== null && row.roomSizeSqm > 0 ? (
                                      <Stack
                                        direction="row"
                                        spacing={1.25}
                                        sx={{ alignItems: 'center' }}
                                      >
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                          sx={{
                                            whiteSpace: 'nowrap',
                                            fontWeight: 600,
                                            fontVariantNumeric: 'tabular-nums',
                                          }}
                                        >
                                          {row.roomSizeSqm} m² ×
                                        </Typography>
                                        <TextField
                                          size="small"
                                          type="number"
                                          label={t('finance:generate.pricePerSqmLabel')}
                                          value={draft.unitRate ?? String(util.unitRateCents / 100)}
                                          error={evalResult.invalidInput}
                                          helperText={
                                            evalResult.invalidInput
                                              ? t('finance:generate.invalidRateError')
                                              : undefined
                                          }
                                          onChange={(e) =>
                                            setDrafts((prev) => ({
                                              ...prev,
                                              [key]: { ...prev[key], unitRate: e.target.value },
                                            }))
                                          }
                                          slotProps={{
                                            inputLabel: { shrink: true },
                                            htmlInput: { min: 0, step: 0.01 },
                                            input: {
                                              endAdornment: (
                                                <InputAdornment position="end">
                                                  ETB/m²
                                                </InputAdornment>
                                              ),
                                            },
                                          }}
                                          sx={{ maxWidth: 220 }}
                                        />
                                      </Stack>
                                    ) : (
                                      <Stack spacing={0.75}>
                                        <Typography variant="caption" color="warning.main">
                                          {t('finance:generate.missingAreaWarning')}
                                        </Typography>
                                        <TextField
                                          size="small"
                                          type="number"
                                          placeholder="0.00"
                                          label={t('finance:generate.fallbackAmountLabel')}
                                          value={draft.amount ?? ''}
                                          error={evalResult.invalidInput}
                                          helperText={
                                            evalResult.invalidInput
                                              ? t('finance:generate.invalidRateError')
                                              : undefined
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
                                                <InputAdornment position="end">ETB</InputAdornment>
                                              ),
                                            },
                                          }}
                                          sx={{ maxWidth: 220 }}
                                        />
                                      </Stack>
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
