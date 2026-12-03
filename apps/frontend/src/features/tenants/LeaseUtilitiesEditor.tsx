import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import {
  Box,
  Button,
  Grid,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type {
  ChargeLineType,
  LeaseRecord,
  UtilityBillingMode,
  UtilityTemplateRecord,
} from '@rent/shared-types';
import type { LeaseUtilityItemInput } from '@rent/shared-validation';
import { useTranslation } from 'react-i18next';

export interface LeaseUtilityDraft {
  key: string;
  utilityTemplateId?: string;
  name: string;
  lineType: Extract<ChargeLineType, 'UTILITY' | 'SERVICE_FEE'>;
  billingMode: UtilityBillingMode;
  fixedAmount: string;
  unitLabel: string;
  unitRate: string;
  lastMeterReading: string;
  isEnabled: boolean;
}

let draftCounter = 0;

function nextDraftKey(prefix: string): string {
  draftCounter += 1;
  return `${prefix}-${draftCounter}`;
}

export function utilityTemplatesToDrafts(templates: UtilityTemplateRecord[]): LeaseUtilityDraft[] {
  return templates
    .filter((tpl) => tpl.isActive)
    .map((tpl) => ({
      key: `tpl-${tpl.id}`,
      utilityTemplateId: tpl.id,
      name: tpl.name,
      lineType: tpl.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
      billingMode: tpl.billingMode,
      fixedAmount: String(tpl.defaultAmountCents / 100),
      unitLabel: tpl.unitLabel ?? '',
      unitRate: String(tpl.unitRateCents / 100),
      lastMeterReading: '',
      isEnabled: true,
    }));
}

export function leaseUtilitiesToDrafts(lease: LeaseRecord): LeaseUtilityDraft[] {
  return lease.utilities.map((u) => ({
    key: u.id,
    utilityTemplateId: u.utilityTemplateId ?? undefined,
    name: u.name,
    lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
    billingMode: u.billingMode,
    fixedAmount: String(u.fixedAmountCents / 100),
    unitLabel: u.unitLabel ?? '',
    unitRate: String(u.unitRateCents / 100),
    lastMeterReading: u.lastMeterReading !== null ? String(u.lastMeterReading) : '',
    isEnabled: u.isEnabled,
  }));
}

export function utilityDraftsToPayloads(drafts: LeaseUtilityDraft[]): LeaseUtilityItemInput[] {
  return drafts
    .filter((item) => item.name.trim().length >= 2)
    .map((item) => {
      const parsedReading =
        item.billingMode === 'METERED' && item.lastMeterReading.trim() !== ''
          ? Number(item.lastMeterReading)
          : undefined;
      return {
        utilityTemplateId: item.utilityTemplateId,
        name: item.name.trim(),
        lineType: item.lineType,
        billingMode: item.billingMode,
        fixedAmount: item.billingMode === 'FIXED' ? Number(item.fixedAmount) || 0 : 0,
        unitLabel: item.billingMode === 'METERED' ? item.unitLabel.trim() || undefined : undefined,
        unitRate: item.billingMode === 'METERED' ? Number(item.unitRate) || 0 : 0,
        lastMeterReading:
          parsedReading !== undefined && Number.isFinite(parsedReading) && parsedReading >= 0
            ? parsedReading
            : undefined,
        isEnabled: item.isEnabled,
      };
    });
}

interface LeaseUtilitiesEditorProps {
  items: LeaseUtilityDraft[];
  templates: UtilityTemplateRecord[];
  onChange: (updater: (prev: LeaseUtilityDraft[]) => LeaseUtilityDraft[]) => void;
  title?: string;
  helperText?: string;
  emptyText?: string;
  meterReadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
}

/**
 * Reusable interactive editor for configuring fixed, variable, and metered utilities on a lease.
 */
export function LeaseUtilitiesEditor({
  items,
  templates,
  onChange,
  title,
  helperText,
  emptyText,
  meterReadingLabel,
  loading = false,
  disabled = false,
}: LeaseUtilitiesEditorProps) {
  const { t } = useTranslation(['tenants', 'buildings']);

  const existingTemplateIds = new Set(
    items.map((item) => item.utilityTemplateId).filter((value): value is string => Boolean(value)),
  );
  const availableTemplates = templates.filter((tpl) => !existingTemplateIds.has(tpl.id));

  const updateItem = (idx: number, patch: Partial<LeaseUtilityDraft>) => {
    onChange((prev) => prev.map((row, rowIdx) => (rowIdx === idx ? { ...row, ...patch } : row)));
  };

  const handleAddTemplate = (templateId: string) => {
    const tpl = availableTemplates.find((entry) => entry.id === templateId);
    if (!tpl) return;
    onChange((prev) => [
      ...prev,
      {
        key: nextDraftKey(`tpl-${tpl.id}`),
        utilityTemplateId: tpl.id,
        name: tpl.name,
        lineType: tpl.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
        billingMode: tpl.billingMode,
        fixedAmount: String(tpl.defaultAmountCents / 100),
        unitLabel: tpl.unitLabel ?? '',
        unitRate: String(tpl.unitRateCents / 100),
        lastMeterReading: '',
        isEnabled: true,
      },
    ]);
  };

  const handleAddCustom = () => {
    onChange((prev) => [
      ...prev,
      {
        key: nextDraftKey('custom'),
        name: '',
        lineType: 'UTILITY',
        billingMode: 'FIXED',
        fixedAmount: '0',
        unitLabel: '',
        unitRate: '0',
        lastMeterReading: '',
        isEnabled: true,
      },
    ]);
  };

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
      >
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {title ?? t('tenants:billing.utilitiesSection')}
          </Typography>
          {helperText ? (
            <Typography variant="caption" color="text.secondary">
              {helperText}
            </Typography>
          ) : null}
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap' }} useFlexGap>
          {availableTemplates.length > 0 ? (
            <TextField
              select
              size="small"
              disabled={disabled}
              label={t('tenants:billing.addFromTemplate')}
              value=""
              onChange={(e) => handleAddTemplate(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              {availableTemplates.map((tpl) => (
                <MenuItem key={tpl.id} value={tpl.id}>
                  {tpl.name} ({t(`buildings:utilities.modes.${tpl.billingMode}`)})
                </MenuItem>
              ))}
            </TextField>
          ) : null}
          <Button
            type="button"
            size="small"
            variant="outlined"
            disabled={disabled}
            startIcon={<AddIcon />}
            onClick={handleAddCustom}
          >
            {t('tenants:billing.addCustomUtility')}
          </Button>
        </Stack>
      </Stack>

      {loading ? (
        <Stack spacing={0.75}>
          <LinearProgress />
          <Typography variant="caption" color="text.secondary">
            {t('tenants:form.loadingUtilities')}
          </Typography>
        </Stack>
      ) : items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {emptyText ?? t('tenants:billing.noUtilities')}
        </Typography>
      ) : (
        <Stack spacing={1.25}>
          {items.map((item, idx) => (
            <Paper
              key={item.key}
              variant="outlined"
              sx={{ p: 1.5, opacity: item.isEnabled ? 1 : 0.65 }}
            >
              <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                <Grid size={{ xs: 12, sm: 3 }}>
                  <TextField
                    fullWidth
                    size="small"
                    disabled={disabled}
                    label={t('tenants:billing.name')}
                    value={item.name}
                    onChange={(e) => updateItem(idx, { name: e.target.value })}
                  />
                </Grid>

                <Grid size={{ xs: 6, sm: 3 }}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    disabled={disabled}
                    label={t('tenants:billing.billingMode')}
                    value={item.billingMode}
                    onChange={(e) =>
                      updateItem(idx, { billingMode: e.target.value as UtilityBillingMode })
                    }
                  >
                    <MenuItem value="FIXED">{t('buildings:utilities.modes.FIXED')}</MenuItem>
                    <MenuItem value="VARIABLE">{t('buildings:utilities.modes.VARIABLE')}</MenuItem>
                    <MenuItem value="METERED">{t('buildings:utilities.modes.METERED')}</MenuItem>
                  </TextField>
                </Grid>

                {item.billingMode === 'METERED' ? (
                  <>
                    <Grid size={{ xs: 6, sm: 2 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        disabled={disabled}
                        label={t('tenants:billing.unitRate')}
                        value={item.unitRate}
                        onChange={(e) => updateItem(idx, { unitRate: e.target.value })}
                        slotProps={{
                          htmlInput: { min: 0, step: 0.01 },
                          input: item.unitLabel
                            ? {
                                endAdornment: (
                                  <InputAdornment position="end">/{item.unitLabel}</InputAdornment>
                                ),
                              }
                            : undefined,
                        }}
                      />
                    </Grid>
                    <Grid size={{ xs: 6, sm: 2 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        disabled={disabled}
                        label={meterReadingLabel ?? t('tenants:billing.lastMeterReading')}
                        value={item.lastMeterReading}
                        onChange={(e) => updateItem(idx, { lastMeterReading: e.target.value })}
                        slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                      />
                    </Grid>
                  </>
                ) : item.billingMode === 'VARIABLE' ? (
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        display: 'block',
                        px: 1.25,
                        py: 0.75,
                        border: 1,
                        borderColor: 'divider',
                        borderRadius: 1,
                        bgcolor: 'action.hover',
                      }}
                    >
                      {t('tenants:form.variableMonthlyHint')}
                    </Typography>
                  </Grid>
                ) : (
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      disabled={disabled}
                      label={t('tenants:billing.fixedAmount')}
                      value={item.fixedAmount}
                      onChange={(e) => updateItem(idx, { fixedAmount: e.target.value })}
                      slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                    />
                  </Grid>
                )}

                <Grid size={{ xs: 12, sm: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                    <Switch
                      size="small"
                      disabled={disabled}
                      checked={item.isEnabled}
                      onChange={(_, checked) => updateItem(idx, { isEnabled: checked })}
                      slotProps={{ input: { 'aria-label': t('tenants:billing.enabled') } }}
                    />
                    <IconButton
                      size="small"
                      color="error"
                      disabled={disabled}
                      onClick={() => onChange((prev) => prev.filter((_, rowIdx) => rowIdx !== idx))}
                    >
                      <DeleteOutlineOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Grid>
              </Grid>
            </Paper>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
