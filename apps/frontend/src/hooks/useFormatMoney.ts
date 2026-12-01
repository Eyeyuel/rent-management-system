import { SUPPORTED_LANGUAGES } from '@rent/shared-config';
import { formatCents } from '@rent/shared-utils';
import { useCallback } from 'react';
import { useAppStore } from '../stores/app-store.ts';

export function useFormatMoney() {
  const language = useAppStore((s) => s.language);
  const intlLocale =
    SUPPORTED_LANGUAGES.find((entry) => entry.code === language)?.intlLocale ?? 'en-US';

  return useCallback(
    (cents: number, currency = 'ETB') => formatCents(cents, currency, intlLocale),
    [intlLocale],
  );
}
