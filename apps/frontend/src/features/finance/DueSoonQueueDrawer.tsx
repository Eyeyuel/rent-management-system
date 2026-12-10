import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import {
  Box,
  Button,
  Chip,
  Divider,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import type {
  AppLanguage,
  BatchNoticeContext,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDrawer, EmptyState, PrintLanguageMenuButton } from '../../components/index.ts';

interface DueSoonQueueDrawerProps {
  open: boolean;
  reminders: UpcomingPaymentReminderRecord[];
  dualLocale: AppLanguage;
  batchBusy: boolean;
  formatMoney: (cents: number) => string;
  onClose: () => void;
  onInspectCharge: (chargeId: string) => void;
  onPayReminder: (reminder: UpcomingPaymentReminderRecord) => void;
  onPrintInvoice: (chargeId: string, lang: AppLanguage) => Promise<void>;
  onPrintBatchSeparatePdfs: (chargeIds: string[], lang: AppLanguage) => Promise<void>;
  onPrintBatchCombinedNotices: (
    chargeIds: string[],
    lang: AppLanguage,
    context: BatchNoticeContext,
  ) => Promise<void>;
}

export function DueSoonQueueDrawer({
  open,
  reminders,
  dualLocale,
  batchBusy,
  formatMoney,
  onClose,
  onInspectCharge,
  onPayReminder,
  onPrintInvoice,
  onPrintBatchSeparatePdfs,
  onPrintBatchCombinedNotices,
}: DueSoonQueueDrawerProps) {
  const { t } = useTranslation(['finance', 'dashboard']);
  const [filterMode, setFilterMode] = useState<'all' | 'due_today'>('all');

  const dueTodayCount = useMemo(
    () => reminders.filter((r) => r.urgency === 'DUE_TODAY' || r.daysUntilDue <= 0).length,
    [reminders],
  );

  const visibleReminders = useMemo(
    () =>
      filterMode === 'due_today'
        ? reminders.filter((r) => r.urgency === 'DUE_TODAY' || r.daysUntilDue <= 0)
        : reminders,
    [filterMode, reminders],
  );

  const visibleTotalCents = useMemo(
    () => visibleReminders.reduce((sum, r) => sum + r.outstandingCents, 0),
    [visibleReminders],
  );
  const visibleChargeIds = useMemo(
    () => visibleReminders.map((r) => r.chargeId),
    [visibleReminders],
  );

  return (
    <AppDrawer
      open={open}
      onClose={onClose}
      width={440}
      title={t('finance:dueSoonDrawer.title', {
        count: visibleReminders.length,
        amount: formatMoney(visibleTotalCents),
      })}
    >
      <Stack spacing={2} sx={{ minHeight: '100%' }}>
        <Stack spacing={1.25}>
          <Typography variant="body2" color="text.secondary">
            {t('finance:dueSoonDrawer.subtitle')}
          </Typography>

          <ToggleButtonGroup
            size="small"
            exclusive
            fullWidth
            value={filterMode}
            onChange={(_e, next: 'all' | 'due_today' | null) => {
              if (next) setFilterMode(next);
            }}
          >
            <ToggleButton value="all">
              {t('finance:dueSoonDrawer.filterAll', { count: reminders.length })}
            </ToggleButton>
            <ToggleButton value="due_today">
              {t('finance:dueSoonDrawer.filterDueToday', { count: dueTodayCount })}
            </ToggleButton>
          </ToggleButtonGroup>
        </Stack>

        <Stack spacing={1.5} sx={{ flexGrow: 1 }}>
          {visibleReminders.length === 0 ? (
            <EmptyState
              title={t('finance:dueSoonDrawer.emptyTitle')}
              description={t('finance:dueSoonDrawer.emptyDesc')}
            />
          ) : (
            visibleReminders.map((r) => {
              const dual = formatDualCalendarDate(r.dueDate, dualLocale);
              const dateText = dual.ec ? `${dual.gc} (${dual.ec})` : r.dueDate.slice(0, 10);
              const dayText =
                r.daysUntilDue <= 0
                  ? t('dashboard:overview.notifications.dueToday')
                  : r.daysUntilDue === 1
                    ? t('dashboard:overview.notifications.dueInOneDay')
                    : t('dashboard:overview.notifications.dueInDays', { days: r.daysUntilDue });
              const chipColor =
                r.urgency === 'DUE_TODAY'
                  ? 'error'
                  : r.urgency === 'DUE_SOON'
                    ? 'warning'
                    : 'primary';

              return (
                <Paper
                  key={r.id}
                  variant="outlined"
                  sx={{ p: 1.75, display: 'flex', flexDirection: 'column', gap: 1.25 }}
                >
                  <Box
                    role="button"
                    tabIndex={0}
                    onClick={() => onInspectCharge(r.chargeId)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onInspectCharge(r.chargeId);
                      }
                    }}
                    sx={{
                      cursor: 'pointer',
                      borderRadius: 1,
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 2,
                      },
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
                          {r.tenantName}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          className="tabular-nums"
                        >
                          {t('finance:generate.roomLabel', { roomNumber: r.roomNumber })} ·{' '}
                          {r.leaseNumber}
                        </Typography>
                      </Box>
                      <Chip size="small" color={chipColor} variant="outlined" label={dayText} />
                    </Stack>

                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1 }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {dateText}
                      </Typography>
                      <Typography
                        variant="subtitle1"
                        className="tabular-nums"
                        sx={{ fontWeight: 700 }}
                      >
                        {formatMoney(r.outstandingCents)}
                      </Typography>
                    </Stack>
                  </Box>

                  <Divider />

                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<ReceiptLongOutlinedIcon />}
                      sx={{ flex: 1 }}
                      onClick={() => onPayReminder(r)}
                    >
                      {t('finance:dueSoonDrawer.payFull')}
                    </Button>
                    <PrintLanguageMenuButton
                      mode="button"
                      size="small"
                      variant="outlined"
                      startIcon={<PictureAsPdfOutlinedIcon />}
                      label={t('finance:dueSoonDrawer.printPdf')}
                      onSelectLanguage={(lang) => void onPrintInvoice(r.chargeId, lang)}
                    />
                  </Stack>
                </Paper>
              );
            })
          )}
        </Stack>

        {visibleChargeIds.length > 0 ? (
          <Box sx={{ pt: 1 }}>
            <Divider sx={{ mb: 1.5 }} />
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="contained"
                disabled={batchBusy}
                label={t('finance:dueSoonDrawer.batchSeparatePdfs', {
                  count: visibleChargeIds.length,
                })}
                onSelectLanguage={(lang) => void onPrintBatchSeparatePdfs(visibleChargeIds, lang)}
              />
              <PrintLanguageMenuButton
                mode="button"
                size="small"
                variant="outlined"
                disabled={batchBusy}
                label={t('finance:dueSoonDrawer.batchCombinedPdf')}
                onSelectLanguage={(lang) =>
                  void onPrintBatchCombinedNotices(
                    visibleChargeIds,
                    lang,
                    filterMode === 'due_today' ? 'due-today' : 'due-soon',
                  )
                }
              />
            </Stack>
          </Box>
        ) : null}
      </Stack>
    </AppDrawer>
  );
}
