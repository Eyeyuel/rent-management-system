import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type InspectionDrawerKind = 'charge' | 'payment' | 'lease';

export interface InspectionDrawerTarget {
  kind: InspectionDrawerKind;
  id: string;
}

interface DrawerStackState {
  active: InspectionDrawerTarget | null;
  history: InspectionDrawerTarget[];
}

const INITIAL_STACK: DrawerStackState = { active: null, history: [] };

export function useInspectionDrawerStack() {
  const { t } = useTranslation(['tenants', 'finance']);
  const [stack, setStack] = useState<DrawerStackState>(INITIAL_STACK);

  const openRoot = useCallback((kind: InspectionDrawerKind, id: string) => {
    setStack({ active: { kind, id }, history: [] });
  }, []);

  const pushTarget = useCallback((kind: InspectionDrawerKind, id: string) => {
    setStack((prev) => ({
      active: { kind, id },
      history: prev.active ? [...prev.history, prev.active] : prev.history,
    }));
  }, []);

  const goBack = useCallback(() => {
    setStack((prev) => {
      const nextActive = prev.history[prev.history.length - 1] ?? null;
      if (!nextActive) {
        return prev;
      }
      return {
        active: nextActive,
        history: prev.history.slice(0, -1),
      };
    });
  }, []);

  const closeAll = useCallback(() => {
    setStack(INITIAL_STACK);
  }, []);

  const previousTarget = stack.history.length > 0 ? stack.history[stack.history.length - 1] : null;
  const backLabel =
    previousTarget?.kind === 'charge'
      ? t('tenants:drawer.backToInvoice')
      : previousTarget?.kind === 'payment'
        ? t('finance:paymentDrawer.backToPayment')
        : previousTarget?.kind === 'lease'
          ? t('tenants:drawer.backToLease')
          : undefined;

  return useMemo(
    () => ({
      activeChargeId: stack.active?.kind === 'charge' ? stack.active.id : null,
      activePaymentId: stack.active?.kind === 'payment' ? stack.active.id : null,
      activeLeaseId: stack.active?.kind === 'lease' ? stack.active.id : null,
      backLabel,
      openRoot,
      pushTarget,
      goBack: previousTarget ? goBack : undefined,
      closeAll,
    }),
    [backLabel, closeAll, goBack, openRoot, previousTarget, pushTarget, stack.active],
  );
}
