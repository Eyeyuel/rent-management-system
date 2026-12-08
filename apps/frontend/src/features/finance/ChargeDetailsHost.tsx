import type { PaymentEntryRecord, RentChargeRecord } from '@rent/shared-types';
import { reversePaymentSchema } from '@rent/shared-validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmReasonDialog, useToast } from '../../components/index.ts';
import { useFormatMoney } from '../../hooks/useFormatMoney.ts';
import { financeService } from '../../services/finance.service.ts';
import { invalidateFinanceGraph, queryKeys } from '../../services/query-keys.ts';
import { ChargeDetailsDrawer } from './ChargeDetailsDrawer.tsx';

export interface ChargeDetailsHostProps {
  chargeId: string | null;
  cachedCharges?: RentChargeRecord[];
  canEdit: boolean;
  canReverse?: boolean;
  confirmedPayment?: PaymentEntryRecord | null;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onChanged: () => Promise<void>;
  onViewLease?: (leaseId: string) => void;
  onPayCharge?: (charge: RentChargeRecord) => void;
  onInspectPayment?: (paymentId: string) => void;
}

export function ChargeDetailsHost({
  chargeId,
  cachedCharges,
  canEdit,
  canReverse = canEdit,
  confirmedPayment = null,
  onClose,
  onBack,
  backLabel,
  onChanged,
  onViewLease,
  onPayCharge,
  onInspectPayment,
}: ChargeDetailsHostProps) {
  const { t } = useTranslation(['finance', 'common']);
  const formatMoney = useFormatMoney();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [reverseTarget, setReverseTarget] = useState<PaymentEntryRecord | null>(null);

  const cachedCharge = chargeId ? (cachedCharges?.find((c) => c.id === chargeId) ?? null) : null;

  const detailQuery = useQuery({
    queryKey: queryKeys.chargeById(chargeId),
    queryFn: () => financeService.getCharge(chargeId!),
    enabled: Boolean(chargeId),
    placeholderData: cachedCharge ?? undefined,
  });

  const resolvedCharge = detailQuery.data ?? cachedCharge ?? null;

  return (
    <>
      <ChargeDetailsDrawer
        open={Boolean(chargeId)}
        charge={resolvedCharge}
        loading={Boolean(chargeId && !resolvedCharge && detailQuery.isLoading)}
        errorMessage={
          chargeId && !resolvedCharge && detailQuery.isError
            ? detailQuery.error instanceof Error
              ? detailQuery.error.message
              : t('finance:invoiceDrawer.loadError')
            : null
        }
        onRetry={() => void detailQuery.refetch()}
        canEdit={canEdit}
        confirmedPayment={confirmedPayment}
        onClose={onClose}
        onBack={onBack}
        backLabel={backLabel}
        onChanged={onChanged}
        onViewLease={onViewLease}
        onPayCharge={onPayCharge}
        onInspectPayment={onInspectPayment}
        onReversePayment={canReverse ? (payment) => setReverseTarget(payment) : undefined}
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
          await onChanged();
        }}
      />
    </>
  );
}
