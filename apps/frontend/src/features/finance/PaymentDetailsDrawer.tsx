import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import UndoOutlinedIcon from '@mui/icons-material/UndoOutlined';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import type { AppLanguage, PaymentEntryRecord } from '@rent/shared-types';
import { formatDisplayDate, formatDualCalendarDate } from '@rent/shared-utils';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppDrawer,
  PrintLanguageMenuButton,
  StatusChip,
  useToast,
} from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { printPdfViaDesktop } from '../../utils/desktop-files.ts';
import { BankIcon } from './BankIcon.tsx';

export interface PaymentDetailsDrawerProps {
  open?: boolean;
  payment: PaymentEntryRecord | null;
  loading?: boolean;
  errorMessage?: string | null;
  canReverse?: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onRetry?: () => void;
  onViewInvoice?: (chargeId: string) => void;
  onViewLease?: (leaseId: string) => void;
  onSelectPayment?: (paymentId: string) => void;
  onReversePayment?: (payment: PaymentEntryRecord) => void;
}

function formatDualDateText(iso: string, dualLocale: AppLanguage): string {
  const dual = formatDualCalendarDate(iso, dualLocale);
  return dual.ec ? `${dual.gc} (${dual.ec})` : formatDisplayDate(iso);
}

interface DetailRowProps {
  label: string;
  value: ReactNode;
}

function DetailRow({ label, value }: DetailRowProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 2,
      }}
    >
      <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
        {label}
      </Typography>
      <Box sx={{ textAlign: 'right', minWidth: 0, wordBreak: 'break-word' }}>{value}</Box>
    </Box>
  );
}

export function PaymentDetailsDrawer({
  open,
  payment,
  loading = false,
  errorMessage = null,
  canReverse = false,
  onClose,
  onBack,
  backLabel,
  onRetry,
  onViewInvoice,
  onViewLease,
  onSelectPayment,
  onReversePayment,
}: PaymentDetailsDrawerProps) {
  const { t, i18n } = useTranslation(['finance', 'common']);
  const dualLocale: AppLanguage =
    i18n.language === 'am' || i18n.language === 'ti' ? i18n.language : 'en';
  const formatMoney = useFormatMoney();
  const { showToast } = useToast();

  const isOpen = open ?? Boolean(payment);

  if (!isOpen) {
    return (
      <AppDrawer open={false} title="" onClose={onClose} onBack={onBack} backLabel={backLabel}>
        {null}
      </AppDrawer>
    );
  }

  if (!payment) {
    return (
      <AppDrawer
        open
        width={520}
        title={
          errorMessage
            ? t('finance:paymentDrawer.loadError')
            : t('finance:paymentDrawer.loadingTitle')
        }
        onClose={onClose}
        onBack={onBack}
        backLabel={backLabel}
      >
        {loading ? (
          <Stack spacing={2}>
            <Skeleton variant="rounded" height={88} />
            <Skeleton variant="rounded" height={160} />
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
            {errorMessage || t('finance:paymentDrawer.loadError')}
          </Alert>
        )}
      </AppDrawer>
    );
  }

  const isReversalEntry = payment.entryType === 'REVERSAL' || payment.amountCents < 0;
  const canPrintInvoice = Boolean(payment.chargeId && payment.entryType !== 'REVERSAL');
  const canShowReverseAction =
    canReverse &&
    !payment.isReversed &&
    (payment.entryType === 'PAYMENT' || payment.entryType === 'DEPOSIT') &&
    Boolean(onReversePayment);
  const showDepositDate =
    Boolean(payment.depositDate) &&
    (payment.paymentMethod === 'CHECK' ||
      payment.depositDate!.slice(0, 10) !== payment.paidAt.slice(0, 10));

  const handlePrintInvoice = async (lang: AppLanguage) => {
    if (!payment.chargeId) return;
    try {
      const payload = await financeService.getInvoiceHtml(payment.chargeId, lang);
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
      open
      width={520}
      title={t('finance:paymentDrawer.title', { entryNumber: payment.entryNumber })}
      onClose={onClose}
      onBack={onBack}
      backLabel={backLabel}
    >
      <Stack spacing={2.5}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ flexWrap: 'wrap', alignItems: 'center' }}
          useFlexGap
        >
          <StatusChip status={payment.entryType} />
          {payment.isReversed ? (
            <Chip
              size="small"
              color="warning"
              variant="outlined"
              label={t('finance:ledger.reversedBadge')}
            />
          ) : null}
          {payment.chargePeriodMonth ? (
            <Chip
              size="small"
              variant="outlined"
              label={t('finance:paymentDrawer.periodBadge', {
                periodMonth: payment.chargePeriodMonth,
              })}
            />
          ) : null}
        </Stack>

        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: 'action.hover',
          }}
        >
          <Typography variant="overline" color="text.secondary">
            {t('finance:paymentDrawer.amountPaidLabel')}
          </Typography>
          <Typography
            variant="h5"
            className="tabular-nums"
            sx={{
              fontWeight: 700,
              color: payment.isReversed
                ? 'text.secondary'
                : isReversalEntry
                  ? 'error.main'
                  : 'success.main',
              textDecoration: payment.isReversed ? 'line-through' : 'none',
            }}
          >
            {formatMoney(payment.amountCents)}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {t('finance:paymentDrawer.paidOnLabel', {
              date: formatDualDateText(payment.paidAt, dualLocale),
            })}
          </Typography>
        </Paper>

        {payment.isReversed ? (
          <Alert
            severity="warning"
            variant="outlined"
            action={
              payment.reversalEntryId && onSelectPayment ? (
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => onSelectPayment(payment.reversalEntryId!)}
                >
                  {t('finance:paymentDrawer.viewReversalAction')}
                </Button>
              ) : undefined
            }
          >
            {payment.reversalEntryNumber
              ? t('finance:paymentDrawer.reversedWithRef', {
                  entryNumber: payment.reversalEntryNumber,
                })
              : t('finance:paymentDrawer.reversedNotice')}
          </Alert>
        ) : null}

        {payment.entryType === 'REVERSAL' && payment.relatedEntryId ? (
          <Alert
            severity="info"
            variant="outlined"
            action={
              onSelectPayment ? (
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => onSelectPayment(payment.relatedEntryId!)}
                >
                  {t('finance:paymentDrawer.viewOriginalAction')}
                </Button>
              ) : undefined
            }
          >
            {t('finance:paymentDrawer.reversesOriginalNotice', {
              entryNumber: payment.relatedEntryNumber ?? payment.relatedEntryId,
            })}
          </Alert>
        ) : null}

        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
          {canPrintInvoice ? (
            <PrintLanguageMenuButton
              mode="button"
              size="small"
              variant="contained"
              label={t('finance:invoiceDrawer.printInvoiceButton')}
              onSelectLanguage={(lang) => void handlePrintInvoice(lang)}
            />
          ) : null}
          {payment.chargeId && onViewInvoice ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<ReceiptLongOutlinedIcon fontSize="small" />}
              onClick={() => onViewInvoice(payment.chargeId!)}
            >
              {t('finance:paymentDrawer.viewInvoice')}
            </Button>
          ) : null}
          {onViewLease ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AssignmentOutlinedIcon fontSize="small" />}
              onClick={() => onViewLease(payment.leaseId)}
            >
              {t('finance:paymentDrawer.viewLease')}
            </Button>
          ) : null}
          {canShowReverseAction ? (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<UndoOutlinedIcon fontSize="small" />}
              onClick={() => onReversePayment?.(payment)}
            >
              {t('finance:actions.reversePayment')}
            </Button>
          ) : null}
        </Stack>

        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
            {t('finance:paymentDrawer.settlementSection')}
          </Typography>
          <Stack spacing={1.25}>
            <DetailRow
              label={t('finance:form.paymentMethod')}
              value={
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {t(`common:status.${payment.paymentMethod}`, {
                    defaultValue: payment.paymentMethod,
                  })}
                </Typography>
              }
            />
            {payment.bankName ? (
              <DetailRow
                label={t('finance:form.bankName')}
                value={
                  <Stack
                    direction="row"
                    spacing={0.75}
                    sx={{ alignItems: 'center', justifyContent: 'flex-end' }}
                  >
                    <BankIcon bankName={payment.bankName} size={18} />
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {payment.bankName}
                    </Typography>
                  </Stack>
                }
              />
            ) : null}
            {payment.chequeNumber ? (
              <DetailRow
                label={t('finance:form.chequeNumber')}
                value={
                  <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 500 }}>
                    {payment.chequeNumber}
                  </Typography>
                }
              />
            ) : null}
            {payment.referenceNumber ? (
              <DetailRow
                label={t('finance:form.paymentReference')}
                value={
                  <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 500 }}>
                    {payment.referenceNumber}
                  </Typography>
                }
              />
            ) : null}
            <DetailRow
              label={t('finance:form.paidDate')}
              value={
                <Typography variant="body2">
                  {formatDualDateText(payment.paidAt, dualLocale)}
                </Typography>
              }
            />
            {showDepositDate ? (
              <DetailRow
                label={t('finance:form.depositDate')}
                value={
                  <Typography variant="body2">
                    {formatDualDateText(payment.depositDate!, dualLocale)}
                  </Typography>
                }
              />
            ) : null}
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
            {t('finance:paymentDrawer.tenantPropertySection')}
          </Typography>
          <Stack spacing={1.25}>
            <DetailRow
              label={t('finance:columns.tenant')}
              value={
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {payment.tenantName}
                  </Typography>
                  {payment.tenantBrandName && payment.tenantBrandName !== payment.tenantName ? (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {payment.tenantBrandName}
                    </Typography>
                  ) : null}
                </Box>
              }
            />
            {payment.tenantTinNumber ? (
              <DetailRow
                label={t('finance:form.tinLabel')}
                value={
                  <Typography variant="body2" className="tabular-nums">
                    {payment.tenantTinNumber}
                  </Typography>
                }
              />
            ) : null}
            {payment.tenantPhone ? (
              <DetailRow
                label={t('finance:paymentDrawer.phoneLabel')}
                value={
                  <Typography variant="body2" className="tabular-nums">
                    {payment.tenantPhone}
                  </Typography>
                }
              />
            ) : null}
            <Divider />
            <DetailRow
              label={t('finance:paymentDrawer.buildingRoomLabel')}
              value={
                <Typography variant="body2">
                  {payment.buildingName} · {payment.roomNumber}
                </Typography>
              }
            />
            <DetailRow
              label={t('finance:paymentDrawer.leaseNumberLabel')}
              value={
                <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 500 }}>
                  {payment.leaseNumber}
                </Typography>
              }
            />
            {payment.chargePeriodMonth ? (
              <DetailRow
                label={t('finance:columns.period')}
                value={<Typography variant="body2">{payment.chargePeriodMonth}</Typography>}
              />
            ) : null}
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
            {t('finance:paymentDrawer.notesAuditSection')}
          </Typography>
          <Stack spacing={1.25}>
            <DetailRow
              label={t('finance:form.remarkNotes')}
              value={
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                  {payment.reason?.trim() ? payment.reason : t('common:labels.none')}
                </Typography>
              }
            />
            <DetailRow
              label={t('finance:paymentDrawer.recordedByLabel')}
              value={
                <Typography variant="body2">
                  {payment.recordedByUsername ?? t('common:labels.system', { defaultValue: '-' })}
                </Typography>
              }
            />
            <DetailRow
              label={t('finance:paymentDrawer.recordedAtLabel')}
              value={
                <Typography variant="body2">
                  {formatDualDateText(payment.createdAt, dualLocale)}
                </Typography>
              }
            />
          </Stack>
        </Paper>
      </Stack>
    </AppDrawer>
  );
}
