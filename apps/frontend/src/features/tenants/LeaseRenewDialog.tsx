import { Alert, Chip, Stack, Typography } from '@mui/material';
import type { LeaseRecord } from '@rent/shared-types';
import { addLeaseMonthsIso, formatDualCalendarDate } from '@rent/shared-utils';
import { type RenewLeaseInput, renewLeaseSchema } from '@rent/shared-validation';
import { useEffect } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  DualCalendarDateField,
  FormDialog,
  FormTextField,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { useZodForm } from '../../hooks/useZodForm.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { useAppStore } from '../../stores/app-store.ts';

type RenewFormInput = z.input<typeof renewLeaseSchema>;

const RENEWAL_PRESETS = [6, 12, 24] as const;

interface LeaseRenewDialogProps {
  lease: LeaseRecord | null;
  onClose: () => void;
  onRenewed: () => Promise<void>;
}

export function LeaseRenewDialog({ lease, onClose, onRenewed }: LeaseRenewDialogProps) {
  const { t } = useTranslation('tenants');
  const language = useAppStore((s) => s.language);
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useZodForm<RenewLeaseInput, RenewFormInput>(renewLeaseSchema, {
    defaultValues: {
      newEndDate: '',
      newMonthlyRent: '',
      notes: '',
    },
  });

  const watchedRent = useWatch({ control, name: 'newMonthlyRent' });

  useEffect(() => {
    if (!lease) return;
    reset({
      newEndDate: addLeaseMonthsIso(lease.endDate.slice(0, 10), 12) || lease.endDate.slice(0, 10),
      newMonthlyRent: lease.monthlyRentCents / 100,
      notes: '',
    });
  }, [lease, reset]);

  const onSubmit = async (values: RenewLeaseInput) => {
    if (!lease) return;
    try {
      await tenantsLeasesService.renewLease(lease.id, {
        newEndDate: values.newEndDate,
        newMonthlyRent: values.newMonthlyRent,
        notes: values.notes?.trim() || undefined,
      });
      showToast(t('toasts.leaseRenewed', { leaseNumber: lease.leaseNumber }), 'success');
      onClose();
      await onRenewed();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toasts.leaseRenewError'), 'error');
    }
  };

  const currentRentCents = lease?.monthlyRentCents ?? 0;
  const parsedRent = Number(watchedRent);
  const nextRentCents =
    Number.isFinite(parsedRent) && parsedRent > 0 ? Math.round(parsedRent * 100) : currentRentCents;
  const rentDeltaCents = nextRentCents - currentRentCents;

  const currentEndDual = lease ? formatDualCalendarDate(lease.endDate, language) : null;

  return (
    <FormDialog
      open={Boolean(lease)}
      maxWidth="md"
      title={t('form.renewTitle', { leaseNumber: lease?.leaseNumber ?? '' })}
      submitLabel={t('form.confirmRenewal')}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      <Stack spacing={2}>
        {lease && currentEndDual ? (
          <Alert severity="info" variant="outlined" sx={{ py: 0.75 }}>
            {t('form.renewCurrentSummary', {
              endDate: currentEndDual.ec
                ? `${currentEndDual.gc} (${currentEndDual.ec} EC)`
                : currentEndDual.gc,
              rent: formatMoney(lease.monthlyRentCents),
              count: lease.renewals.length,
            })}
          </Alert>
        ) : null}

        <Stack
          direction="row"
          spacing={0.75}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {t('form.extendByLabel')}
          </Typography>
          {RENEWAL_PRESETS.map((months) => (
            <Chip
              key={months}
              size="small"
              clickable
              variant="outlined"
              label={t('form.extendMonthsChip', { months })}
              onClick={() => {
                if (!lease) return;
                const next = addLeaseMonthsIso(lease.endDate.slice(0, 10), months);
                if (next) {
                  setValue('newEndDate', next, { shouldValidate: true, shouldDirty: true });
                }
              }}
            />
          ))}
        </Stack>

        <DualCalendarDateField
          name="newEndDate"
          control={control}
          label={t('form.newEndDate')}
          required
        />

        <Stack spacing={0.75}>
          <FormTextField
            name="newMonthlyRent"
            control={control}
            label={t('form.updatedMonthlyRent')}
            type="number"
          />
          {lease ? (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Chip
                size="small"
                variant="outlined"
                color={rentDeltaCents > 0 ? 'info' : rentDeltaCents < 0 ? 'warning' : 'default'}
                label={
                  rentDeltaCents === 0
                    ? t('form.rentDeltaUnchanged')
                    : t('form.rentDeltaChange', {
                        sign: rentDeltaCents > 0 ? '+' : '-',
                        amount: formatMoney(Math.abs(rentDeltaCents)),
                      })
                }
              />
            </Stack>
          ) : null}
        </Stack>

        <FormTextField
          name="notes"
          control={control}
          label={t('form.renewalNotes')}
          multiline
          minRows={2}
        />
      </Stack>
    </FormDialog>
  );
}
