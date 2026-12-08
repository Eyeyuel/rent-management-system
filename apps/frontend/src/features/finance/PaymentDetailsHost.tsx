import type { PaymentEntryRecord } from '@rent/shared-types';
import { reversePaymentSchema } from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmReasonDialog, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { invalidateFinanceGraph, queryKeys } from '../../services/query-keys.ts';
import { PaymentDetailsDrawer } from './PaymentDetailsDrawer.tsx';

export interface PaymentDetailsHostProps {
  paymentId: string | null;
  cachedPayments?: PaymentEntryRecord[];
  canReverse: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onChanged?: () => Promise<void>;
  onViewInvoice?: (chargeId: string) => void;
  onViewLease?: (leaseId: string) => void;
  onSelectPayment?: (paymentId: string) => void;
}

export function PaymentDetailsHost({
  paymentId,
  cachedPayments,
  canReverse,
  onClose,
  onBack,
  backLabel,
  onChanged,
  onViewInvoice,
  onViewLease,
  onSelectPayment,
}: PaymentDetailsHostProps) {
  const { t } = useTranslation(['finance', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [reverseTarget, setReverseTarget] = useState<PaymentEntryRecord | null>(null);

  const cachedPayment = paymentId
    ? (cachedPayments?.find((entry) => entry.id === paymentId) ?? null)
    : null;

  const paymentQuery = useQuery({
    queryKey: queryKeys.paymentById(paymentId),
    queryFn: () => financeService.getPayment(paymentId!),
    enabled: Boolean(paymentId),
    placeholderData: cachedPayment ?? undefined,
  });

  const resolvedPayment = paymentQuery.data ?? cachedPayment ?? null;

  return (
    <>
      <PaymentDetailsDrawer
        open={Boolean(paymentId)}
        payment={resolvedPayment}
        loading={Boolean(paymentId && !resolvedPayment && paymentQuery.isLoading)}
        errorMessage={
          paymentId && !resolvedPayment && paymentQuery.isError
            ? paymentQuery.error instanceof Error
              ? paymentQuery.error.message
              : t('finance:paymentDrawer.loadError')
            : null
        }
        canReverse={canReverse}
        onClose={onClose}
        onBack={onBack}
        backLabel={backLabel}
        onRetry={() => void paymentQuery.refetch()}
        onViewInvoice={onViewInvoice}
        onViewLease={onViewLease}
        onSelectPayment={onSelectPayment}
        onReversePayment={(payment) => setReverseTarget(payment)}
      />

      <ConfirmReasonDialog
        open={Boolean(reverseTarget)}
        title={t('finance:reverse.title', {
          entryNumber: reverseTarget?.entryNumber ?? '',
        })}
        description={t('finance:reverse.description', {
          amount: reverseTarget ? formatMoney(reverseTarget.amountCents) : '',
        })}
        confirmLabel={t('finance:reverse.confirmLabel')}
        reasonLabel={t('finance:reverse.reasonLabel')}
        schema={reversePaymentSchema}
        onClose={() => setReverseTarget(null)}
        onConfirm={async ({ reason }) => {
          if (!reverseTarget) return;
          await financeService.reversePayment(reverseTarget.id, { reason });
          showToast(
            t('finance:toasts.reversedEntry', { entryNumber: reverseTarget.entryNumber }),
            'success',
          );
          setReverseTarget(null);
          await invalidateFinanceGraph(queryClient);
          if (onChanged) {
            await onChanged();
          }
        }}
      />
    </>
  );
}
