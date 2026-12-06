import type { PaymentEntryRecord, RentChargeRecord } from '@rent/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { financeService } from '../../services/finance.service.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { ChargeDetailsDrawer } from './ChargeDetailsDrawer.tsx';

export interface ChargeDetailsHostProps {
  chargeId: string | null;
  cachedCharges?: RentChargeRecord[];
  canEdit: boolean;
  confirmedPayment?: PaymentEntryRecord | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onViewLease?: (leaseId: string) => void;
  onPayCharge?: (charge: RentChargeRecord) => void;
}

export function ChargeDetailsHost({
  chargeId,
  cachedCharges,
  canEdit,
  confirmedPayment = null,
  onClose,
  onChanged,
  onViewLease,
  onPayCharge,
}: ChargeDetailsHostProps) {
  const { t } = useTranslation(['finance', 'common']);

  const cachedCharge = chargeId ? (cachedCharges?.find((c) => c.id === chargeId) ?? null) : null;

  const fallbackQuery = useQuery({
    queryKey: queryKeys.chargeById(chargeId),
    queryFn: () => financeService.getCharge(chargeId!),
    enabled: Boolean(chargeId && !cachedCharge),
  });

  const resolvedCharge = cachedCharge ?? fallbackQuery.data ?? null;

  return (
    <ChargeDetailsDrawer
      open={Boolean(chargeId)}
      charge={resolvedCharge}
      loading={Boolean(chargeId && !cachedCharge && fallbackQuery.isLoading)}
      errorMessage={
        chargeId && !cachedCharge && fallbackQuery.isError
          ? fallbackQuery.error instanceof Error
            ? fallbackQuery.error.message
            : t('finance:invoiceDrawer.loadError')
          : null
      }
      onRetry={() => void fallbackQuery.refetch()}
      canEdit={canEdit}
      confirmedPayment={confirmedPayment}
      onClose={onClose}
      onChanged={onChanged}
      onViewLease={onViewLease}
      onPayCharge={onPayCharge}
    />
  );
}
