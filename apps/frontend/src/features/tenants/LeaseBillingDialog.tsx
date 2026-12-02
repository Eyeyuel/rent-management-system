import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import {
  Box,
  Button,
  Divider,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type { ChargeLineType, LeaseRecord, UtilityBillingMode } from '@rent/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog, useToast } from '../../components/index.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';

interface LeaseUtilityDraft {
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

interface LeaseBillingDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function toUtilityDrafts(lease: LeaseRecord): LeaseUtilityDraft[] {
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

export function LeaseBillingDialog({ lease, onClose, onSaved }: LeaseBillingDialogProps) {
  if (!lease) return null;
  return (
    <LeaseBillingDialogContent key={lease.id} lease={lease} onClose={onClose} onSaved={onSaved} />
  );
}

function LeaseBillingDialogContent({
  lease,
  onClose,
  onSaved,
}: {
  lease: LeaseRecord;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation(['tenants', 'buildings', 'common']);
  const { showToast } = useToast();

  const [vatEnabled, setVatEnabled] = useState(lease.vatEnabled);
  const [withholdingRatePercent, setWithholdingRatePercent] = useState(
    String(lease.withholdingRateBps / 100),
  );
  const [items, setItems] = useState<LeaseUtilityDraft[]>(() => toUtilityDrafts(lease));
  const [saving, setSaving] = useState(false);

  const templatesQuery = useQuery({
    queryKey: queryKeys.buildingUtilities(lease.buildingId),
    queryFn: () => buildingsService.listUtilities(lease.buildingId),
  });

  const existingTemplateIds = new Set(
    items.map((item) => item.utilityTemplateId).filter((v): v is string => Boolean(v)),
  );
  const availableTemplates = (templatesQuery.data ?? []).filter(
    (tpl) => !existingTemplateIds.has(tpl.id),
  );

  const updateItem = (idx: number, patch: Partial<LeaseUtilityDraft>) => {
    setItems((prev) => prev.map((row, rowIdx) => (rowIdx === idx ? { ...row, ...patch } : row)));
  };

  const handleAddTemplate = (templateId: string) => {
    const tpl = availableTemplates.find((entry) => entry.id === templateId);
    if (!tpl) return;
    setItems((prev) => [
      ...prev,
      {
        key: `tpl-${tpl.id}-${Date.now()}`,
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
    setItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}`,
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

  const handleSave = async () => {
    setSaving(true);
    try {
      await tenantsLeasesService.updateLeaseBilling(lease.id, {
        vatEnabled,
        withholdingRatePercent: Number(withholdingRatePercent) || 0,
        utilities: items
          .filter((item) => item.name.trim().length >= 2)
          .map((item) => ({
            utilityTemplateId: item.utilityTemplateId,
            name: item.name.trim(),
            lineType: item.lineType,
            billingMode: item.billingMode,
            fixedAmount: item.billingMode === 'METERED' ? 0 : Number(item.fixedAmount) || 0,
            unitLabel:
              item.billingMode === 'METERED' ? item.unitLabel.trim() || undefined : undefined,
            unitRate: item.billingMode === 'METERED' ? Number(item.unitRate) || 0 : 0,
            lastMeterReading:
              item.billingMode === 'METERED' && item.lastMeterReading !== ''
                ? Number(item.lastMeterReading)
                : undefined,
            isEnabled: item.isEnabled,
          })),
      });
      showToast(
        t('tenants:toasts.leaseBillingSaved', { leaseNumber: lease.leaseNumber }),
        'success',
      );
      onClose();
      await onSaved();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('tenants:toasts.leaseBillingError'),
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      open={Boolean(lease)}
      onClose={onClose}
      maxWidth="md"
      title={t('tenants:billing.title', { leaseNumber: lease.leaseNumber })}
      actions={
        <>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="contained" onClick={() => void handleSave()} disabled={saving}>
            {saving ? t('common:actions.saving') : t('tenants:billing.saveBilling')}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5} sx={{ mt: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          {t('tenants:billing.subtitle', {
            tenantName: lease.tenantName,
            roomNumber: lease.roomNumber,
          })}
        </Typography>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
            {t('tenants:billing.taxSection')}
          </Typography>
          <Grid container spacing={2} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, md: 7 }}>
              <FormControlLabel
                control={
                  <Switch checked={vatEnabled} onChange={(_, checked) => setVatEnabled(checked)} />
                }
                label={t('tenants:billing.vatToggle')}
              />
              <FormHelperText sx={{ mt: 0 }}>{t('tenants:billing.vatHelper')}</FormHelperText>
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label={t('tenants:billing.withholdingPercent')}
                helperText={t('tenants:billing.withholdingHelper')}
                value={withholdingRatePercent}
                onChange={(e) => setWithholdingRatePercent(e.target.value)}
                slotProps={{ htmlInput: { min: 0, max: 50, step: 0.5 } }}
              />
            </Grid>
          </Grid>
        </Paper>

        <Divider />

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {t('tenants:billing.utilitiesSection')}
          </Typography>
          <Stack direction="row" spacing={1}>
            {availableTemplates.length > 0 ? (
              <TextField
                select
                size="small"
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
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddCustom}
            >
              {t('tenants:billing.addCustomUtility')}
            </Button>
          </Stack>
        </Stack>

        {items.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('tenants:billing.noUtilities')}
          </Typography>
        ) : (
          <Stack spacing={1.5}>
            {items.map((item, idx) => (
              <Paper key={item.key} variant="outlined" sx={{ p: 1.5 }}>
                <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      fullWidth
                      size="small"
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
                      label={t('tenants:billing.billingMode')}
                      value={item.billingMode}
                      onChange={(e) =>
                        updateItem(idx, { billingMode: e.target.value as UtilityBillingMode })
                      }
                    >
                      <MenuItem value="FIXED">{t('buildings:utilities.modes.FIXED')}</MenuItem>
                      <MenuItem value="VARIABLE">
                        {t('buildings:utilities.modes.VARIABLE')}
                      </MenuItem>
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
                          label={t('tenants:billing.unitRate')}
                          value={item.unitRate}
                          onChange={(e) => updateItem(idx, { unitRate: e.target.value })}
                          slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 6, sm: 2 }}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label={t('tenants:billing.lastMeterReading')}
                          value={item.lastMeterReading}
                          onChange={(e) => updateItem(idx, { lastMeterReading: e.target.value })}
                          slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                        />
                      </Grid>
                    </>
                  ) : (
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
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
                        checked={item.isEnabled}
                        onChange={(_, checked) => updateItem(idx, { isEnabled: checked })}
                        slotProps={{ input: { 'aria-label': t('tenants:billing.enabled') } }}
                      />
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() =>
                          setItems((prev) => prev.filter((_, rowIdx) => rowIdx !== idx))
                        }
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
    </AppDialog>
  );
}
