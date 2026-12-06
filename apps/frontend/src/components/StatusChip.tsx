import { Chip, type ChipProps } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { commonEn } from '../i18n/locales/en/common.ts';

type KnownStatusKey = keyof typeof commonEn.status;

const KNOWN_STATUS_KEYS = new Set<string>(Object.keys(commonEn.status));

const STATUS_COLOR_MAP: Record<string, ChipProps['color']> = {
  VACANT: 'success',
  OCCUPIED: 'primary',
  MAINTENANCE: 'warning',
  ACTIVE: 'success',
  ENDED: 'default',
  TERMINATED: 'error',
  OPEN: 'warning',
  PAID: 'success',
  VOID: 'default',
  PAYMENT: 'success',
  DEPOSIT: 'secondary',
  ADJUSTMENT: 'info',
  REVERSAL: 'error',
  Active: 'success',
  Disabled: 'default',
  VOIDED: 'default',
  POSTED: 'success',
  SKIPPED_OFFLINE: 'default',
  SENT: 'success',
  FAILED: 'error',
};

interface StatusChipProps extends Omit<ChipProps, 'label'> {
  status: string;
  label?: string;
}

/**
 * Shared domain status badge with centralized semantic palette mapping.
 */
export function StatusChip({ status, label, color, size = 'small', ...props }: StatusChipProps) {
  const { t } = useTranslation('common');
  const translatedLabel = KNOWN_STATUS_KEYS.has(status)
    ? t(`status.${status as KnownStatusKey}`)
    : status;

  return (
    <Chip
      size={size}
      color={color ?? STATUS_COLOR_MAP[status] ?? 'default'}
      label={label ?? translatedLabel}
      {...props}
    />
  );
}
