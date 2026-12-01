import { Chip, type ChipProps } from '@mui/material';

const STATUS_COLOR_MAP: Record<string, ChipProps['color']> = {
  VACANT: 'success',
  OCCUPIED: 'primary',
  MAINTENANCE: 'warning',
  ACTIVE: 'success',
  ENDED: 'default',
  TERMINATED: 'error',
  OPEN: 'warning',
  PARTIAL: 'info',
  PAID: 'success',
  VOID: 'default',
  PAYMENT: 'success',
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
  return (
    <Chip
      size={size}
      color={color ?? STATUS_COLOR_MAP[status] ?? 'default'}
      label={label ?? status}
      {...props}
    />
  );
}
