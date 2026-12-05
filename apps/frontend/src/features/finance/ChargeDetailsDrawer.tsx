import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import {
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import type { AppLanguage, ChargeLineType, RentChargeRecord } from '@rent/shared-types';
import { formatDisplayDate, formatDualCalendarDate } from '@rent/shared-utils';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDrawer, ConfirmDeleteDialog, StatusChip, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { printPdfViaDesktop } from '../../utils/desktop-files.ts';

interface ChargeDetailsDrawerProps {
  charge: RentChargeRecord | null;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onViewLease?: (leaseId: string) => void;
}

function formatRate(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/\.?0+$/, '');
}

export function ChargeDetailsDrawer({
  charge,
  canEdit,
  onClose,
  onChanged,
  onViewLease,
}: ChargeDetailsDrawerProps) {
  const { t, i18n } = useTranslation(['finance', 'buildings', 'common']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();

  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] =
    useState<Extract<ChargeLineType, 'UTILITY' | 'SERVICE_FEE'>>('UTILITY');
  const [newAmount, setNewAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteLineTarget, setDeleteLineTarget] = useState<{
    id: string;
    label: string;
    amountCents: number;
  } | null>(null);

  if (!charge) return null;

  const isMutable = canEdit && charge.status !== 'VOID';

  const handleAddLine = async () => {
    const amountNum = Number(newAmount);
    if (newLabel.trim().length < 2 || !Number.isFinite(amountNum) || amountNum <= 0) {
      return;
    }
    setBusy(true);
    try {
      await financeService.addChargeLineItem(charge.id, {
        label: newLabel.trim(),
        lineType: newCategory,
        amount: amountNum,
      });
      setNewLabel('');
      setNewAmount('');
      showToast(t('finance:toasts.lineAdded'), 'success');
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('finance:toasts.lineError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveLine = async (itemId: string) => {
    setBusy(true);
    try {
      await financeService.removeChargeLineItem(charge.id, itemId);
      showToast(t('finance:toasts.lineRemoved'), 'success');
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('finance:toasts.lineError'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePrintInvoice = async () => {
    try {
      const payload = await financeService.getInvoiceHtml(charge.id);
      await printPdfViaDesktop(payload, showToast);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('finance:toasts.unableToRenderInvoice'),
        'error',
      );
    }
  };

  return (
    <AppDrawer
      open={Boolean(charge)}
      width={540}
      title={t('finance:invoiceDrawer.title', { periodMonth: charge.periodMonth })}
      onClose={onClose}
    >
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            {t('finance:invoiceDrawer.subtitle', {
              leaseNumber: charge.leaseNumber,
              tenantName: charge.tenantName,
              roomNumber: charge.roomNumber,
            })}
          </Typography>
          <Stack
            direction="row"
            spacing={1}
            sx={{ mt: 1, flexWrap: 'wrap', alignItems: 'center' }}
            useFlexGap
          >
            <StatusChip status={charge.status} />
            {charge.cycleMonths > 1 ? (
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={t('finance:cycleBadge', { months: charge.cycleMonths })}
              />
            ) : null}
            <Chip
              size="small"
              variant="outlined"
              label={t('finance:invoiceDrawer.dueDateLabel', {
                date: (() => {
                  const dual = formatDualCalendarDate(charge.dueDate, dualLocale);
                  return dual.ec ? `${dual.gc} (${dual.ec})` : formatDisplayDate(charge.dueDate);
                })(),
              })}
            />
          </Stack>
          {charge.periodStartDate && charge.periodEndDate ? (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 0.75 }}
            >
              {t('finance:invoiceDrawer.coverageLabel', {
                from: charge.periodStartDate.slice(0, 10),
                to: charge.periodEndDate.slice(0, 10),
                months: charge.cycleMonths,
              })}
            </Typography>
          ) : null}
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
          <Button
            size="small"
            variant="contained"
            startIcon={<PrintOutlinedIcon />}
            onClick={() => void handlePrintInvoice()}
          >
            {t('finance:invoiceDrawer.printInvoiceButton')}
          </Button>
          {onViewLease ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<HistoryOutlinedIcon />}
              onClick={() => onViewLease(charge.leaseId)}
            >
              {t('finance:invoiceDrawer.viewLeaseButton')}
            </Button>
          ) : null}
        </Stack>

        <Divider />

        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
            {t('finance:invoiceDrawer.lineItemsTitle')}
          </Typography>
          <Table size="small">
            <TableBody>
              {charge.lineItems.map((line) => (
                <TableRow key={line.id}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {line.label}
                    </Typography>
                    {line.quantity !== null && line.unitRateCents !== null ? (
                      <Typography variant="caption" color="text.secondary">
                        {line.lineType === 'BASE_RENT' || line.notes?.includes('months')
                          ? `${line.quantity} mo × ${formatMoney(line.unitRateCents)}`
                          : `${line.quantity} m² × ${formatMoney(line.unitRateCents)}`}
                      </Typography>
                    ) : line.previousReading !== null && line.currentReading !== null ? (
                      <Typography variant="caption" color="text.secondary">
                        {line.previousReading} → {line.currentReading}
                        {line.unitRateCents !== null ? ` @ ${formatMoney(line.unitRateCents)}` : ''}
                      </Typography>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" variant="outlined" label={line.lineType} />
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}
                  >
                    {formatMoney(line.amountCents)}
                  </TableCell>
                  {isMutable ? (
                    <TableCell align="right" sx={{ width: 40 }}>
                      {line.lineType !== 'BASE_RENT' ? (
                        <Tooltip title={t('finance:invoiceDrawer.removeLineTooltip')}>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={busy}
                            onClick={() =>
                              setDeleteLineTarget({
                                id: line.id,
                                label: line.label,
                                amountCents: line.amountCents,
                              })
                            }
                          >
                            <DeleteOutlineOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>

        {isMutable ? (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
              {t('finance:invoiceDrawer.addLineTitle')}
            </Typography>
            <Grid container spacing={1} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  fullWidth
                  size="small"
                  label={t('finance:invoiceDrawer.lineLabel')}
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3 }}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label={t('finance:invoiceDrawer.lineCategory')}
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(
                      e.target.value as Extract<ChargeLineType, 'UTILITY' | 'SERVICE_FEE'>,
                    )
                  }
                >
                  <MenuItem value="UTILITY">{t('buildings:utilities.categories.UTILITY')}</MenuItem>
                  <MenuItem value="SERVICE_FEE">
                    {t('buildings:utilities.categories.SERVICE_FEE')}
                  </MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label={t('finance:invoiceDrawer.lineAmount')}
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddIcon />}
                  disabled={busy || newLabel.trim().length < 2 || !(Number(newAmount) > 0)}
                  onClick={() => void handleAddLine()}
                >
                  {t('finance:invoiceDrawer.addLineButton')}
                </Button>
              </Grid>
            </Grid>
          </Paper>
        ) : null}

        <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
          <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
            {t('finance:invoiceDrawer.breakdownTitle')}
          </Typography>
          <Stack spacing={0.75}>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                {t('finance:invoiceDrawer.baseRent')}
              </Typography>
              <Typography variant="body2">{formatMoney(charge.baseRentCents)}</Typography>
            </Stack>
            {charge.vatRateBps > 0 ? (
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  {t('finance:invoiceDrawer.vat', { rate: formatRate(charge.vatRateBps) })}
                </Typography>
                <Typography variant="body2">+ {formatMoney(charge.vatCents)}</Typography>
              </Stack>
            ) : null}
            {charge.withholdingRateBps > 0 ? (
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  {t('finance:invoiceDrawer.withholding', {
                    rate: formatRate(charge.withholdingRateBps),
                  })}
                </Typography>
                <Typography variant="body2">- {formatMoney(charge.withholdingCents)}</Typography>
              </Stack>
            ) : null}
            {charge.utilitiesTotalCents > 0 ? (
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  {t('finance:invoiceDrawer.utilities')}
                </Typography>
                <Typography variant="body2">+ {formatMoney(charge.utilitiesTotalCents)}</Typography>
              </Stack>
            ) : null}
            <Divider sx={{ my: 0.5 }} />
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t('finance:invoiceDrawer.netTotal')}
              </Typography>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {formatMoney(charge.amountCents)}
              </Typography>
            </Stack>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                {t('finance:invoiceDrawer.paidToDate')}
              </Typography>
              <Typography variant="body2">{formatMoney(charge.paidCents)}</Typography>
            </Stack>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 700 }}>
                {t('finance:invoiceDrawer.outstanding')}
              </Typography>
              <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 700 }}>
                {formatMoney(charge.outstandingCents)}
              </Typography>
            </Stack>
          </Stack>
        </Paper>
      </Stack>

      <ConfirmDeleteDialog
        open={Boolean(deleteLineTarget)}
        title={t('finance:invoiceDrawer.removeLineConfirmTitle')}
        itemLabel={deleteLineTarget?.label}
        description={t('finance:invoiceDrawer.removeLineConfirmDesc', {
          label: deleteLineTarget?.label ?? '',
          amount: deleteLineTarget ? formatMoney(deleteLineTarget.amountCents) : '',
        })}
        onClose={() => setDeleteLineTarget(null)}
        onConfirm={async () => {
          if (!deleteLineTarget) return;
          await handleRemoveLine(deleteLineTarget.id);
        }}
      />
    </AppDrawer>
  );
}
