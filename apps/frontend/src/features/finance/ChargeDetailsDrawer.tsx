import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import type {
  AppLanguage,
  ChargeLineType,
  PaymentEntryRecord,
  RentChargeRecord,
} from '@rent/shared-types';
import { formatDisplayDate, formatDualCalendarDate } from '@rent/shared-utils';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppDrawer,
  ConfirmDeleteDialog,
  PrintLanguageMenuButton,
  StatusChip,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { printPdfViaDesktop } from '../../utils/desktop-files.ts';

interface ChargeDetailsDrawerProps {
  open?: boolean;
  charge: RentChargeRecord | null;
  loading?: boolean;
  errorMessage?: string | null;
  canEdit: boolean;
  confirmedPayment?: PaymentEntryRecord | null;
  onClose: () => void;
  onRetry?: () => void;
  onChanged: () => Promise<void>;
  onViewLease?: (leaseId: string) => void;
  onPayCharge?: (charge: RentChargeRecord) => void;
}

function formatRate(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/\.?0+$/, '');
}

export function ChargeDetailsDrawer({
  open,
  charge,
  loading = false,
  errorMessage = null,
  canEdit,
  confirmedPayment = null,
  onClose,
  onRetry,
  onChanged,
  onViewLease,
  onPayCharge,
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
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editCategory, setEditCategory] =
    useState<Extract<ChargeLineType, 'UTILITY' | 'SERVICE_FEE'>>('UTILITY');
  const [editAmount, setEditAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteLineTarget, setDeleteLineTarget] = useState<{
    id: string;
    label: string;
    amountCents: number;
  } | null>(null);

  const chargeId = charge?.id ?? null;
  useEffect(() => {
    setEditingLineId(null);
    setDeleteLineTarget(null);
  }, [chargeId]);

  const isOpen = open ?? Boolean(charge);

  if (!isOpen) {
    return (
      <AppDrawer open={false} title="" onClose={onClose}>
        {null}
      </AppDrawer>
    );
  }

  if (!charge) {
    return (
      <AppDrawer
        open
        width={540}
        title={
          errorMessage
            ? t('finance:invoiceDrawer.loadError')
            : t('finance:invoiceDrawer.loadingTitle')
        }
        onClose={onClose}
      >
        {loading ? (
          <Stack spacing={2}>
            <Skeleton variant="rounded" height={64} />
            <Skeleton variant="rounded" height={140} />
            <Skeleton variant="rounded" height={160} />
          </Stack>
        ) : (
          <Alert
            severity="error"
            action={
              onRetry ? (
                <Button color="inherit" size="small" onClick={onRetry}>
                  {t('common:actions.retry')}
                </Button>
              ) : undefined
            }
          >
            {errorMessage || t('finance:invoiceDrawer.loadError')}
          </Alert>
        )}
      </AppDrawer>
    );
  }

  const isMutable = canEdit && charge.status === 'OPEN';
  const canPay = Boolean(onPayCharge && charge.status === 'OPEN' && charge.outstandingCents > 0);

  const handleStartEdit = (line: RentChargeRecord['lineItems'][number]) => {
    setEditingLineId(line.id);
    setEditLabel(line.label);
    setEditCategory(line.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY');
    setEditAmount(String(line.amountCents / 100));
  };

  const handleCancelEdit = () => {
    setEditingLineId(null);
  };

  const handleSaveEdit = async (itemId: string) => {
    const amountNum = Number(editAmount);
    if (editLabel.trim().length < 2 || !Number.isFinite(amountNum) || amountNum <= 0) {
      return;
    }
    setBusy(true);
    try {
      await financeService.updateChargeLineItem(charge.id, itemId, {
        label: editLabel.trim(),
        lineType: editCategory,
        amount: amountNum,
      });
      setEditingLineId(null);
      showToast(t('finance:toasts.lineUpdated'), 'success');
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('finance:toasts.lineError'), 'error');
    } finally {
      setBusy(false);
    }
  };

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

  const handlePrintInvoice = async (lang: AppLanguage) => {
    try {
      const payload = await financeService.getInvoiceHtml(charge.id, lang);
      await printPdfViaDesktop(payload, showToast);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('finance:toasts.unableToRenderInvoice'),
        'error',
      );
    }
  };

  const handlePrintReceipt = async (paymentId: string, lang: AppLanguage) => {
    try {
      const payload = await financeService.getReceiptHtml(paymentId, lang);
      await printPdfViaDesktop(payload, showToast);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t('finance:toasts.unableToRenderReceipt'),
        'error',
      );
    }
  };

  const activeConfirmation =
    confirmedPayment && confirmedPayment.chargeId === charge.id ? confirmedPayment : null;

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
          {(charge.tenantBrandName && charge.tenantBrandName !== charge.tenantName) ||
          charge.tenantTinNumber ? (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 0.25 }}
            >
              {[
                charge.tenantBrandName && charge.tenantBrandName !== charge.tenantName
                  ? charge.tenantBrandName
                  : null,
                charge.tenantTinNumber
                  ? `${t('finance:form.tinLabel')}: ${charge.tenantTinNumber}`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          ) : null}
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

        {activeConfirmation ? (
          <Alert severity="success" variant="outlined">
            <Stack spacing={1}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {t('finance:invoiceDrawer.paymentConfirmedTitle', {
                    entryNumber: activeConfirmation.entryNumber,
                  })}
                </Typography>
                <Typography variant="body2">
                  {t('finance:invoiceDrawer.paymentConfirmedDesc', {
                    amount: formatMoney(activeConfirmation.amountCents),
                    method: t(`common:status.${activeConfirmation.paymentMethod}`, {
                      defaultValue: activeConfirmation.paymentMethod,
                    }),
                  })}
                </Typography>
              </Box>
              <Box>
                <PrintLanguageMenuButton
                  mode="button"
                  size="small"
                  variant="contained"
                  color="success"
                  label={t('finance:invoiceDrawer.printReceiptButton')}
                  onSelectLanguage={(lang) => void handlePrintReceipt(activeConfirmation.id, lang)}
                />
              </Box>
            </Stack>
          </Alert>
        ) : null}

        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
          {canPay && onPayCharge ? (
            <Button
              size="small"
              variant="contained"
              startIcon={<ReceiptLongOutlinedIcon />}
              onClick={() => onPayCharge(charge)}
            >
              {t('finance:invoiceDrawer.payInvoiceButton')}
            </Button>
          ) : null}
          <PrintLanguageMenuButton
            mode="button"
            size="small"
            variant={canPay ? 'outlined' : 'contained'}
            label={t('finance:invoiceDrawer.printInvoiceButton')}
            onSelectLanguage={(lang) => void handlePrintInvoice(lang)}
          />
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
          {charge.status === 'PAID' ? (
            <Alert
              severity="info"
              variant="outlined"
              icon={<LockOutlinedIcon fontSize="small" />}
              sx={{ mb: 1.5 }}
            >
              {t('finance:invoiceDrawer.paidReadOnlyNotice')}
            </Alert>
          ) : charge.status === 'VOID' ? (
            <Alert severity="warning" variant="outlined" sx={{ mb: 1.5 }}>
              {t('finance:invoiceDrawer.voidReadOnlyNotice')}
            </Alert>
          ) : null}
          <Table size="small">
            <TableBody>
              {charge.lineItems.map((line) => {
                const isEditingRow = isMutable && editingLineId === line.id;
                const isMonthlyUnit =
                  line.lineType === 'BASE_RENT' ||
                  /\bmonths?\b/i.test(line.notes ?? '') ||
                  (!line.notes && line.quantity === charge.cycleMonths);
                const qtySubtitle =
                  line.quantity !== null && line.unitRateCents !== null
                    ? isMonthlyUnit
                      ? `${line.quantity} mo × ${formatMoney(line.unitRateCents)}`
                      : `${line.quantity} m² × ${formatMoney(line.unitRateCents)}${
                          charge.cycleMonths > 1 ? ` × ${charge.cycleMonths} mo` : ''
                        }`
                    : line.previousReading !== null && line.currentReading !== null
                      ? `${line.previousReading} → ${line.currentReading}${
                          line.unitRateCents !== null ? ` @ ${formatMoney(line.unitRateCents)}` : ''
                        }`
                      : null;

                return (
                  <TableRow key={line.id}>
                    {isEditingRow ? (
                      <TableCell colSpan={4}>
                        <Paper variant="outlined" sx={{ p: 1.25 }}>
                          <Grid container spacing={1} sx={{ alignItems: 'center' }}>
                            <Grid size={{ xs: 12, sm: 5 }}>
                              <TextField
                                fullWidth
                                size="small"
                                label={t('finance:invoiceDrawer.lineLabel')}
                                value={editLabel}
                                onChange={(e) => setEditLabel(e.target.value)}
                              />
                            </Grid>
                            <Grid size={{ xs: 6, sm: 3 }}>
                              <TextField
                                select
                                fullWidth
                                size="small"
                                label={t('finance:invoiceDrawer.lineCategory')}
                                value={editCategory}
                                onChange={(e) =>
                                  setEditCategory(
                                    e.target.value as Extract<
                                      ChargeLineType,
                                      'UTILITY' | 'SERVICE_FEE'
                                    >,
                                  )
                                }
                              >
                                <MenuItem value="UTILITY">
                                  {t('buildings:utilities.categories.UTILITY')}
                                </MenuItem>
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
                                value={editAmount}
                                onChange={(e) => setEditAmount(e.target.value)}
                                slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                              />
                            </Grid>
                            <Grid size={{ xs: 12 }}>
                              <Stack
                                direction="row"
                                spacing={1}
                                sx={{ justifyContent: 'flex-end' }}
                              >
                                <Button
                                  size="small"
                                  color="inherit"
                                  disabled={busy}
                                  onClick={handleCancelEdit}
                                >
                                  {t('common:actions.cancel')}
                                </Button>
                                <Button
                                  size="small"
                                  variant="contained"
                                  disabled={
                                    busy || editLabel.trim().length < 2 || !(Number(editAmount) > 0)
                                  }
                                  onClick={() => void handleSaveEdit(line.id)}
                                >
                                  {t('finance:invoiceDrawer.saveLineButton')}
                                </Button>
                              </Stack>
                            </Grid>
                          </Grid>
                        </Paper>
                      </TableCell>
                    ) : (
                      <>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {line.label}
                          </Typography>
                          {qtySubtitle ? (
                            <Typography variant="caption" color="text.secondary">
                              {qtySubtitle}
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
                          <TableCell align="right" sx={{ width: 84, whiteSpace: 'nowrap' }}>
                            {line.lineType === 'BASE_RENT' ? (
                              <Tooltip title={t('finance:invoiceDrawer.baseRentLockedTooltip')}>
                                <LockOutlinedIcon
                                  fontSize="small"
                                  sx={{ color: 'text.disabled', verticalAlign: 'middle', mr: 0.5 }}
                                />
                              </Tooltip>
                            ) : (
                              <Stack
                                direction="row"
                                spacing={0.25}
                                sx={{ justifyContent: 'flex-end' }}
                              >
                                <Tooltip title={t('finance:invoiceDrawer.editLineTooltip')}>
                                  <IconButton
                                    size="small"
                                    aria-label={t('finance:invoiceDrawer.editLineTooltip')}
                                    disabled={busy}
                                    onClick={() => handleStartEdit(line)}
                                  >
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title={t('finance:invoiceDrawer.removeLineTooltip')}>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    aria-label={t('finance:invoiceDrawer.removeLineTooltip')}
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
                              </Stack>
                            )}
                          </TableCell>
                        ) : null}
                      </>
                    )}
                  </TableRow>
                );
              })}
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
