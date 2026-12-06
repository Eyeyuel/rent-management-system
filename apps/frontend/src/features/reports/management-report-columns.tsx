import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import type {
  AppLanguage,
  ExpectedVsCollectedRow,
  RentCollectedRow,
  UncollectedAccrualRow,
} from '@rent/shared-types';
import { formatDualCalendarDate } from '@rent/shared-utils';
import type { TFunction } from 'i18next';
import type { DataTableColumn } from '../../components/index.ts';
import { StatusChip } from '../../components/index.ts';
import { BankIcon } from '../finance/BankIcon.tsx';

type FormatMoney = (cents: number) => string;

interface ManagementColumnContext {
  t: TFunction<readonly ['reports', 'tenants', 'finance', 'common', 'buildings']>;
  formatMoney: FormatMoney;
  dualLocale: AppLanguage;
  onOpenLease: (leaseId: string) => void;
  onOpenCharge: (chargeId: string) => void;
}

function formatIsoRange(start: string | null, end: string | null): string {
  if (!start || !end) return '—';
  return `${start.slice(0, 10)} → ${end.slice(0, 10)}`;
}

export function buildUncollectedColumns({
  t,
  formatMoney,
  onOpenLease,
}: ManagementColumnContext): Array<DataTableColumn<UncollectedAccrualRow, unknown>> {
  return [
    {
      id: 'rowNum',
      header: t('reports:management.columns.no'),
      cell: (i) => i.row.index + 1,
    },
    {
      accessorKey: 'tenantName',
      header: t('reports:management.columns.tenant'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Stack spacing={0.25}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Button
                size="small"
                variant="text"
                onClick={() => onOpenLease(row.leaseId)}
                sx={{ p: 0, minWidth: 0, fontWeight: 600, justifyContent: 'flex-start' }}
              >
                {row.tenantName}
              </Button>
              {row.isUnderLitigation ? (
                <Chip
                  size="small"
                  color="error"
                  variant="outlined"
                  label={t('reports:management.columns.underLitigation')}
                />
              ) : null}
            </Stack>
            {row.tenantBrandName && row.tenantBrandName !== row.tenantName ? (
              <Typography variant="caption" color="text.secondary">
                {row.tenantBrandName}
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
    { accessorKey: 'roomNumber', header: t('reports:management.columns.room') },
    {
      accessorKey: 'areaSqm',
      header: t('reports:management.columns.areaSqm'),
      cell: (i) => {
        const v = i.getValue<number | null>();
        return v !== null ? v : '—';
      },
    },
    {
      accessorKey: 'unitPricePerSqmWithVatCents',
      header: t('reports:management.columns.unitPriceWithVat'),
      cell: (i) => {
        const v = i.getValue<number | null>();
        return v !== null ? formatMoney(v) : '—';
      },
    },
    { accessorKey: 'overdueMonths', header: t('reports:management.columns.months') },
    {
      accessorKey: 'monthlyRentBeforeVatCents',
      header: t('reports:management.columns.monthlyBeforeVat'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'monthlyRentWithVatCents',
      header: t('reports:management.columns.monthlyWithVat'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'daysOverdue',
      header: t('reports:management.columns.daysOverdue'),
      cell: (i) => {
        const days = i.getValue<number>();
        const row = i.row.original;
        return (
          <Chip
            size="small"
            color={row.isUnderLitigation || days > 90 ? 'error' : days > 30 ? 'warning' : 'default'}
            variant="outlined"
            label={t('reports:management.daysText', { count: days })}
          />
        );
      },
    },
    {
      accessorKey: 'unpaidCents',
      header: t('reports:management.columns.unpaid'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? formatMoney(v) : '—';
      },
    },
    {
      accessorKey: 'underLitigationCents',
      header: t('reports:management.columns.underLitigation'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? (
          <Typography variant="body2" color="error.main" sx={{ fontWeight: 700 }}>
            {formatMoney(v)}
          </Typography>
        ) : (
          '—'
        );
      },
    },
    {
      accessorKey: 'totalCents',
      header: t('reports:management.columns.total'),
      cell: (i) => (
        <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {formatMoney(i.getValue<number>())}
        </Typography>
      ),
    },
  ];
}

export function buildRentCollectedColumns({
  t,
  formatMoney,
  dualLocale,
  onOpenLease,
}: ManagementColumnContext): Array<DataTableColumn<RentCollectedRow, unknown>> {
  return [
    {
      id: 'rowNum',
      header: t('reports:management.columns.no'),
      cell: (i) => i.row.index + 1,
    },
    {
      accessorKey: 'tenantName',
      header: t('reports:management.columns.tenant'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Stack spacing={0.25}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {row.tenantName}
            </Typography>
            {row.tenantBrandName && row.tenantBrandName !== row.tenantName ? (
              <Typography variant="caption" color="text.secondary">
                {row.tenantBrandName}
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
    { accessorKey: 'roomNumber', header: t('reports:management.columns.room') },
    {
      accessorKey: 'leaseNumber',
      header: t('reports:management.columns.leaseNumber'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Button
            size="small"
            variant="text"
            onClick={() => onOpenLease(row.leaseId)}
            sx={{ px: 0.5, minWidth: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
          >
            {row.leaseNumber}
          </Button>
        );
      },
    },
    {
      accessorKey: 'rentCollectedCents',
      header: t('reports:management.columns.rentCollected'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? formatMoney(v) : '—';
      },
    },
    {
      accessorKey: 'guaranteeCents',
      header: t('reports:management.columns.guaranteeDeposit'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? (
          <Typography variant="body2" color="info.main" sx={{ fontWeight: 600 }}>
            {formatMoney(v)}
          </Typography>
        ) : (
          '—'
        );
      },
    },
    {
      accessorKey: 'totalCents',
      header: t('reports:management.columns.total'),
      cell: (i) => (
        <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {formatMoney(i.getValue<number>())}
        </Typography>
      ),
    },
    {
      accessorKey: 'paidAt',
      header: t('reports:management.columns.paidAt'),
      cell: (i) => {
        const dual = formatDualCalendarDate(i.getValue<string>(), dualLocale);
        return (
          <Box>
            <Typography variant="body2">{dual.gc}</Typography>
            {dual.ec ? (
              <Typography variant="caption" color="text.secondary">
                {dual.ec}
              </Typography>
            ) : null}
          </Box>
        );
      },
    },
    {
      accessorKey: 'bankOrMethodLabel',
      header: t('reports:management.columns.bank'),
      cell: (i) => {
        const row = i.row.original;
        const displayLabel = row.bankName
          ? row.bankName
          : t(`common:status.${row.paymentMethod}`, { defaultValue: row.paymentMethod });
        return (
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            {row.bankName ? <BankIcon bankName={row.bankName} size={20} /> : null}
            <Typography variant="body2" noWrap>
              {displayLabel}
            </Typography>
          </Stack>
        );
      },
    },
    {
      id: 'reference',
      header: t('reports:management.columns.reference'),
      cell: (i) => i.row.original.referenceNumber ?? i.row.original.entryNumber,
    },
  ];
}

export function buildExpectedColumns({
  t,
  formatMoney,
  onOpenLease,
  onOpenCharge,
}: ManagementColumnContext): Array<DataTableColumn<ExpectedVsCollectedRow, unknown>> {
  return [
    {
      id: 'rowNum',
      header: t('reports:management.columns.no'),
      cell: (i) => i.row.index + 1,
    },
    {
      accessorKey: 'tenantName',
      header: t('reports:management.columns.tenant'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Stack spacing={0.25}>
            <Button
              size="small"
              variant="text"
              onClick={() => onOpenLease(row.leaseId)}
              sx={{ p: 0, minWidth: 0, fontWeight: 600, justifyContent: 'flex-start' }}
            >
              {row.tenantName}
            </Button>
            {row.tenantBrandName && row.tenantBrandName !== row.tenantName ? (
              <Typography variant="caption" color="text.secondary">
                {row.tenantBrandName}
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
    { accessorKey: 'roomNumber', header: t('reports:management.columns.room') },
    {
      accessorKey: 'areaSqm',
      header: t('reports:management.columns.areaSqm'),
      cell: (i) => {
        const v = i.getValue<number | null>();
        return v !== null ? v : '—';
      },
    },
    {
      id: 'contractPeriod',
      header: t('reports:management.columns.contractPeriod'),
      cell: (i) => formatIsoRange(i.row.original.contractStartDate, i.row.original.contractEndDate),
    },
    {
      id: 'lastPaymentDuration',
      header: t('reports:management.columns.lastPaymentDuration'),
      cell: (i) =>
        formatIsoRange(i.row.original.lastPaymentStartDate, i.row.original.lastPaymentEndDate),
    },
    { accessorKey: 'cycleMonths', header: t('reports:management.columns.months') },
    {
      accessorKey: 'monthlyRentBeforeVatCents',
      header: t('reports:management.columns.monthlyBeforeVat'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'expectedTotalCents',
      header: t('reports:management.columns.expectedTotal'),
      cell: (i) => (
        <Button
          size="small"
          variant="text"
          onClick={() => onOpenCharge(i.row.original.chargeId)}
          sx={{ p: 0, minWidth: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        >
          {formatMoney(i.getValue<number>())}
        </Button>
      ),
    },
    {
      accessorKey: 'collectedCents',
      header: t('reports:management.columns.collected'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? (
          <Typography variant="body2" color="success.main" sx={{ fontWeight: 700 }}>
            {formatMoney(v)}
          </Typography>
        ) : (
          '—'
        );
      },
    },
    {
      accessorKey: 'remainingUncollectedCents',
      header: t('reports:management.columns.remaining'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? (
          <Typography variant="body2" color="warning.main" sx={{ fontWeight: 700 }}>
            {formatMoney(v)}
          </Typography>
        ) : (
          formatMoney(0)
        );
      },
    },
    {
      id: 'referenceNumber',
      header: t('reports:management.columns.reference'),
      cell: (i) => i.row.original.referenceNumber ?? '—',
    },
    {
      accessorKey: 'status',
      header: t('reports:management.columns.status'),
      cell: (i) => <StatusChip status={i.getValue<ExpectedVsCollectedRow['status']>()} />,
    },
  ];
}
