import {
  Alert,
  Button,
  Divider,
  FormControlLabel,
  FormHelperText,
  Grid,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type { LeaseRecord } from '@rent/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDialog, useToast } from '../../components/index.ts';
import { buildingsService } from '../../services/buildings.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import {
  LeaseUtilitiesEditor,
  type LeaseUtilityDraft,
  leaseUtilitiesToDrafts,
  utilityDraftsToPayloads,
} from './LeaseUtilitiesEditor.tsx';

interface LeaseBillingDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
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
  const { t } = useTranslation(['tenants', 'common']);
  const { showToast } = useToast();

  const [vatEnabled, setVatEnabled] = useState(lease.vatEnabled);
  const [withholdingRatePercent, setWithholdingRatePercent] = useState(
    String(lease.withholdingRateBps / 100),
  );
  const [items, setItems] = useState<LeaseUtilityDraft[]>(() => leaseUtilitiesToDrafts(lease));
  const [saving, setSaving] = useState(false);

  const templatesQuery = useQuery({
    queryKey: queryKeys.buildingUtilities(lease.buildingId),
    queryFn: () => buildingsService.listUtilities(lease.buildingId),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await tenantsLeasesService.updateLeaseBilling(lease.id, {
        vatEnabled,
        withholdingRatePercent: Number(withholdingRatePercent) || 0,
        utilities: utilityDraftsToPayloads(items),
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

        <Alert severity="info" variant="outlined" sx={{ py: 0.75 }}>
          {t('tenants:billing.recalcScopeNotice')}
        </Alert>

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

        <LeaseUtilitiesEditor
          items={items}
          templates={templatesQuery.data ?? []}
          roomSizeSqm={lease.roomSizeSqm ?? null}
          onChange={setItems}
          disabled={saving}
        />
      </Stack>
    </AppDialog>
  );
}
