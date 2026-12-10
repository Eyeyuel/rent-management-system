import { Button, Chip, Stack, Typography } from '@mui/material';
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

/** Tab 1: Compact 7-column layout fitting cleanly without horizontal scroll. */
export function buildUncollectedColumns({
  t,
  formatMoney,
  onOpenLease,
}: ManagementColumnContext): Array<DataTableColumn<UncollectedAccrualRow, unknown>> {
  return [
    {
      id: 'rowNum',
      header: t('reports:management.columns.no'),
      cell: (i) => (
        <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
          {i.row.index + 1}
        </Typography>
      ),
    },
    {
      accessorKey: 'tenantName',
      header: t('reports:management.columns.tenantAndUnit'),
      cell: (i) => {
        const row = i.row.original;
        const unitParts: string[] = [
          t('reports:management.columns.roomSummary', { room: row.roomNumber }),
        ];
        if (row.areaSqm !== null) unitParts.push(`${row.areaSqm} m²`);
        if (row.unitPricePerSqmWithVatCents !== null) {
          unitParts.push(`${formatMoney(row.unitPricePerSqmWithVatCents)}/m²`);
        }

        return (
          <Stack spacing={0.25}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Button
                size="small"
                variant="text"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenLease(row.leaseId);
                }}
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
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontFamily: 'monospace' }}
              className="tabular-nums"
            >
              {unitParts.join(' · ')}
            </Typography>
          </Stack>
        );
      },
    },
    {
      accessorKey: 'monthlyRentBeforeVatCents',
      header: t('reports:management.columns.rentMoCombined'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Stack spacing={0.25} className="tabular-nums">
            <Typography variant="body2">{formatMoney(row.monthlyRentBeforeVatCents)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {t('reports:management.columns.inclVatPrefix', {
                amount: formatMoney(row.monthlyRentWithVatCents),
              })}
            </Typography>
          </Stack>
        );
      },
    },
    {
      accessorKey: 'daysOverdue',
      header: t('reports:management.columns.monthsAndOverdue'),
      cell: (i) => {
        const row = i.row.original;
        const days = row.daysOverdue;
        return (
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2" className="tabular-nums">
              {t('reports:management.columns.monthsShort', { count: row.overdueMonths })}
            </Typography>
            <Chip
              size="small"
              color={
                row.isUnderLitigation || days > 90 ? 'error' : days > 30 ? 'warning' : 'default'
              }
              variant="outlined"
              label={t('reports:management.columns.daysShort', { count: days })}
              className="tabular-nums"
            />
          </Stack>
        );
      },
    },
    {
      accessorKey: 'unpaidCents',
      header: t('reports:management.columns.unpaid'),
      cell: (i) => {
        const v = i.getValue<number>();
        return (
          <Typography variant="body2" className="tabular-nums">
            {v > 0 ? formatMoney(v) : '—'}
          </Typography>
        );
      },
    },
    {
      accessorKey: 'underLitigationCents',
      header: t('reports:management.columns.litigationShort'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? (
          <Typography
            variant="body2"
            color="error.main"
            sx={{ fontWeight: 700 }}
            className="tabular-nums"
          >
            {formatMoney(v)}
          </Typography>
        ) : (
          <Typography variant="body2" color="text.secondary">
            —
          </Typography>
        );
      },
    },
    {
      accessorKey: 'totalCents',
      header: t('reports:management.columns.totalDue'),
      cell: (i) => (
        <Typography variant="body2" sx={{ fontWeight: 700 }} className="tabular-nums">
          {formatMoney(i.getValue<number>())}
        </Typography>
      ),
    },
  ];
}

/** Tab 2: Compact 6-column layout with Type badge fitting cleanly without horizontal scroll. */
export function buildRentCollectedColumns({
  t,
  formatMoney,
  dualLocale,
  onOpenLease,
}: ManagementColumnContext): Array<DataTableColumn<RentCollectedRow, unknown>> {
  return [
    {
      accessorKey: 'tenantName',
      header: t('reports:management.columns.tenantAndUnit'),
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
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
              {t('reports:management.columns.roomSummary', { room: row.roomNumber })}
            </Typography>
          </Stack>
        );
      },
    },
    {
      accessorKey: 'leaseNumber',
      header: t('reports:management.columns.leaseNumber'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Button
            size="small"
            variant="text"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLease(row.leaseId);
            }}
            sx={{
              p: 0,
              minWidth: 0,
              fontWeight: 600,
              fontSize: '0.8rem',
              fontFamily: 'monospace',
            }}
            className="tabular-nums"
          >
            {row.leaseNumber}
          </Button>
        );
      },
    },
    {
      accessorKey: 'paidAt',
      header: t('reports:management.columns.paidAt'),
      cell: (i) => {
        const dual = formatDualCalendarDate(i.getValue<string>(), dualLocale);
        return (
          <Stack spacing={0.25} className="tabular-nums">
            <Typography variant="body2">{dual.gc}</Typography>
            {dual.ec ? (
              <Typography variant="caption" color="text.secondary">
                {dual.ec}
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
    {
      id: 'bankAndRef',
      header: t('reports:management.columns.bankAndRef'),
      cell: (i) => {
        const row = i.row.original;
        const bankLabel = row.bankName
          ? row.bankName
          : t(`common:status.${row.paymentMethod}`, { defaultValue: row.paymentMethod });
        return (
          <Stack spacing={0.25}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              {row.bankName ? <BankIcon bankName={row.bankName} size={16} /> : null}
              <Typography variant="body2" noWrap>
                {bankLabel}
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
              {row.referenceNumber ?? row.entryNumber}
            </Typography>
          </Stack>
        );
      },
    },
    {
      id: 'paymentType',
      header: t('reports:management.columns.paymentType'),
      cell: (i) => {
        const row = i.row.original;
        const isDeposit = row.guaranteeCents > 0 && row.rentCollectedCents === 0;
        return (
          <Chip
            size="small"
            variant="outlined"
            color={isDeposit ? 'secondary' : 'success'}
            label={
              isDeposit
                ? t('reports:management.columns.typeGuaranteeDeposit')
                : t('reports:management.columns.typeRentPayment')
            }
          />
        );
      },
    },
    {
      accessorKey: 'totalCents',
      header: t('reports:management.columns.amountCol'),
      align: 'right',
      cell: (i) => {
        const row = i.row.original;
        const isDeposit = row.guaranteeCents > 0 && row.rentCollectedCents === 0;
        if (isDeposit) {
          return (
            <Typography
              variant="body2"
              color="info.main"
              sx={{ fontWeight: 700 }}
              className="tabular-nums"
            >
              {t('reports:management.columns.plusGuarantee', {
                amount: formatMoney(row.guaranteeCents),
              })}
            </Typography>
          );
        }
        return (
          <Typography
            variant="body2"
            color="success.main"
            sx={{ fontWeight: 700 }}
            className="tabular-nums"
          >
            {formatMoney(row.totalCents)}
          </Typography>
        );
      },
    },
  ];
}

/** Tab 3: Compact 7-column layout fitting cleanly without horizontal scroll. */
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
      cell: (i) => (
        <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
          {i.row.index + 1}
        </Typography>
      ),
    },
    {
      accessorKey: 'tenantName',
      header: t('reports:management.columns.tenantAndUnit'),
      cell: (i) => {
        const row = i.row.original;
        const unitParts: string[] = [
          t('reports:management.columns.roomSummary', { room: row.roomNumber }),
        ];
        if (row.areaSqm !== null) unitParts.push(`${row.areaSqm} m²`);
        return (
          <Stack spacing={0.25}>
            <Button
              size="small"
              variant="text"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLease(row.leaseId);
              }}
              sx={{ p: 0, minWidth: 0, fontWeight: 600, justifyContent: 'flex-start' }}
            >
              {row.tenantName}
            </Button>
            {row.tenantBrandName && row.tenantBrandName !== row.tenantName ? (
              <Typography variant="caption" color="text.secondary">
                {row.tenantBrandName}
              </Typography>
            ) : null}
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontFamily: 'monospace' }}
              className="tabular-nums"
            >
              {unitParts.join(' · ')}
            </Typography>
          </Stack>
        );
      },
    },
    {
      id: 'contractAndLastPaid',
      header: t('reports:management.columns.contractAndLastPaid'),
      cell: (i) => {
        const row = i.row.original;
        const contractRange = formatIsoRange(row.contractStartDate, row.contractEndDate);
        const lastPaidRange = formatIsoRange(row.lastPaymentStartDate, row.lastPaymentEndDate);
        return (
          <Stack spacing={0.25} className="tabular-nums">
            <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>
              {contractRange}
            </Typography>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography
                variant="caption"
                component="span"
                color="text.secondary"
                sx={{ fontFamily: 'monospace' }}
              >
                {lastPaidRange}
              </Typography>
              <Typography variant="caption" component="span" color="text.secondary">
                · {t('reports:management.columns.monthsShort', { count: row.cycleMonths })}
              </Typography>
            </Stack>
          </Stack>
        );
      },
    },
    {
      accessorKey: 'monthlyRentBeforeVatCents',
      header: t('reports:management.columns.monthlyBeforeVat'),
      cell: (i) => (
        <Typography variant="body2" className="tabular-nums">
          {formatMoney(i.getValue<number>())}
        </Typography>
      ),
    },
    {
      accessorKey: 'expectedTotalCents',
      header: t('reports:management.columns.expectedAndCollected'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Stack spacing={0.25} className="tabular-nums">
            <Button
              size="small"
              variant="text"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCharge(row.chargeId);
              }}
              sx={{ p: 0, minWidth: 0, fontWeight: 700, justifyContent: 'flex-start' }}
            >
              {formatMoney(row.expectedTotalCents)}
            </Button>
            <Typography
              variant="caption"
              color={row.collectedCents > 0 ? 'success.main' : 'text.secondary'}
              sx={{ fontWeight: row.collectedCents > 0 ? 600 : 400 }}
            >
              {row.collectedCents > 0
                ? t('reports:management.columns.collectedPrefix', {
                    amount: formatMoney(row.collectedCents),
                  })
                : '—'}
            </Typography>
          </Stack>
        );
      },
    },
    {
      accessorKey: 'remainingUncollectedCents',
      header: t('reports:management.columns.remaining'),
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? (
          <Typography
            variant="body2"
            color="warning.main"
            sx={{ fontWeight: 700 }}
            className="tabular-nums"
          >
            {formatMoney(v)}
          </Typography>
        ) : (
          <Typography variant="body2" color="text.secondary" className="tabular-nums">
            {formatMoney(0)}
          </Typography>
        );
      },
    },
    {
      accessorKey: 'status',
      header: t('reports:management.columns.statusAndRef'),
      cell: (i) => {
        const row = i.row.original;
        return (
          <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
            <StatusChip status={row.status} />
            {row.referenceNumber ? (
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                {row.referenceNumber}
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
  ];
}
