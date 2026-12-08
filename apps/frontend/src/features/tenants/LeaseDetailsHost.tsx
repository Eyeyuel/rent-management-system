import type { LeaseRecord, RentChargeRecord } from '@rent/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/index.ts';
import { queryKeys } from '../../services/query-keys.ts';
import { reportsService } from '../../services/reports.service.ts';
import { tenantsLeasesService } from '../../services/tenants-leases.service.ts';
import { saveExportedDocumentViaDesktop } from '../../utils/desktop-files.ts';
import { LeaseBillingDialog } from './LeaseBillingDialog.tsx';
import { LeaseDetailsDrawer } from './LeaseDetailsDrawer.tsx';
import { LeaseLitigationDialog } from './LeaseLitigationDialog.tsx';
import { LeaseRenewDialog } from './LeaseRenewDialog.tsx';
import { RecordDepositDialog } from './RecordDepositDialog.tsx';

export interface LeaseDetailsHostProps {
  leaseId: string | null;
  cachedLeases?: LeaseRecord[];
  canManage: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  onChanged: () => Promise<void>;
  onInspectCharge?: (charge: RentChargeRecord) => void;
  onInspectPayment?: (paymentId: string) => void;
  onPayCharge?: (charge: RentChargeRecord) => void;
}

export function LeaseDetailsHost({
  leaseId,
  cachedLeases,
  canManage,
  onClose,
  onBack,
  backLabel,
  onChanged,
  onInspectCharge,
  onInspectPayment,
  onPayCharge,
}: LeaseDetailsHostProps) {
  const { t } = useTranslation(['tenants', 'common']);
  const { showToast } = useToast();
  const [billingTarget, setBillingTarget] = useState<LeaseRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<LeaseRecord | null>(null);
  const [litigationTarget, setLitigationTarget] = useState<LeaseRecord | null>(null);
  const [depositTarget, setDepositTarget] = useState<LeaseRecord | null>(null);

  const cachedLease = leaseId ? (cachedLeases?.find((l) => l.id === leaseId) ?? null) : null;

  const fallbackQuery = useQuery({
    queryKey: queryKeys.leaseById(leaseId),
    queryFn: () => tenantsLeasesService.getLease(leaseId!),
    enabled: Boolean(leaseId && !cachedLease),
  });

  const resolvedLease = cachedLease ?? fallbackQuery.data ?? null;

  const handleExportWord = useCallback(
    async (lease: LeaseRecord) => {
      try {
        const doc = await reportsService.exportLeaseAgreementWord(lease.id);
        await saveExportedDocumentViaDesktop(doc, 'word', showToast, {
          successMessage: t('tenants:toasts.savedWordAgreement', { fileName: doc.fileName }),
        });
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : t('tenants:toasts.exportAgreementError'),
          'error',
        );
      }
    },
    [showToast, t],
  );

  return (
    <>
      <LeaseDetailsDrawer
        open={Boolean(leaseId)}
        lease={resolvedLease}
        loading={Boolean(leaseId && !cachedLease && fallbackQuery.isLoading)}
        errorMessage={
          leaseId && !cachedLease && fallbackQuery.isError
            ? fallbackQuery.error instanceof Error
              ? fallbackQuery.error.message
              : t('tenants:drawer.loadError')
            : null
        }
        onRetry={() => void fallbackQuery.refetch()}
        canManage={canManage}
        onClose={onClose}
        onBack={onBack}
        backLabel={backLabel}
        onRenew={(target) => setRenewTarget(target)}
        onEditBilling={(target) => setBillingTarget(target)}
        onManageLitigation={(target) => setLitigationTarget(target)}
        onRecordDeposit={(target) => setDepositTarget(target)}
        onExportWord={(target) => void handleExportWord(target)}
        onInspectCharge={onInspectCharge}
        onInspectPayment={onInspectPayment}
        onPayCharge={onPayCharge}
      />

      <LeaseBillingDialog
        lease={billingTarget}
        onClose={() => setBillingTarget(null)}
        onSaved={onChanged}
      />

      <LeaseRenewDialog
        lease={renewTarget}
        onClose={() => setRenewTarget(null)}
        onRenewed={onChanged}
      />

      <LeaseLitigationDialog
        lease={litigationTarget}
        onClose={() => setLitigationTarget(null)}
        onSaved={onChanged}
      />

      <RecordDepositDialog
        lease={depositTarget}
        onClose={() => setDepositTarget(null)}
        onSaved={onChanged}
      />
    </>
  );
}
