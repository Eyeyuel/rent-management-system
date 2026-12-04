import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { Button, Chip, Stack, Typography } from '@mui/material';
import type {
  AccountStatementRow,
  CollectionSummaryRow,
  ExpenseLedgerRow,
  ExpenseStatementRow,
  InvoiceTaxDetailRow,
  LeaseRenewalHistoryRow,
  OccupancyReportRow,
  OverdueBalanceRow,
  TenantRosterRow,
  UnitPerformanceRow,
  UtilityUsageReportRow,
} from '@rent/shared-types';
import {
  formatDisplayDate,
  formatDualCalendarDate,
  formatFloorShortCode,
} from '@rent/shared-utils';
import type { TFunction } from 'i18next';
import { StatusChip, type DataTableColumn } from '../../components/index.ts';

type FormatMoneyFn = (cents: number) => string;

function translateKnownStatus(t: TFunction<'reports'>, key: string | null | undefined): string {
  if (!key) return '—';
  return t(`statuses.${key}` as never, { defaultValue: key });
}

export function buildCollectionReportColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<CollectionSummaryRow, unknown>> {
  return [
    {
      accessorKey: 'buildingName',
      header: t('columns.building'),
      truncate: true,
      maxWidth: 170,
      cell: (i) => `${i.row.original.buildingCode} · ${i.getValue<string>()}`,
    },
    { accessorKey: 'roomCount', header: t('columns.rooms'), align: 'right' },
    {
      accessorKey: 'baseRentCents',
      header: t('columns.baseRent'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'vatCents',
      header: t('columns.vat'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'utilitiesTotalCents',
      header: t('columns.utilities'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'billedCents',
      header: t('columns.billed'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'collectedCents',
      header: t('columns.collected'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'outstandingCents',
      header: t('columns.outstanding'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'expensesCents',
      header: t('columns.expenses'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'netOperatingCents',
      header: t('columns.netOperating'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'collectionRatePercent',
      header: t('columns.ratePct'),
      align: 'right',
      cell: (i) => {
        const val = i.getValue<number | null>();
        return val !== null && val !== undefined ? `${val}%` : '—';
      },
    },
  ];
}

export function buildUtilityUsageColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<UtilityUsageReportRow, unknown>> {
  return [
    { accessorKey: 'periodMonth', header: t('columns.period') },
    {
      accessorKey: 'roomNumber',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 150,
      cell: (i) => {
        const r = i.row.original;
        return `${r.buildingCode} · ${formatFloorShortCode(r.floor)} #${r.roomNumber}`;
      },
    },
    { accessorKey: 'tenantName', header: t('columns.tenant'), truncate: true, maxWidth: 135 },
    { accessorKey: 'utilityName', header: t('columns.utilityName'), truncate: true, maxWidth: 130 },
    {
      accessorKey: 'billingMode',
      header: t('columns.billingMode'),
      cell: (i) => {
        const val = i.getValue<string | null>();
        return val ? (
          <Chip size="small" variant="outlined" label={translateKnownStatus(t, val)} />
        ) : (
          '—'
        );
      },
    },
    {
      accessorKey: 'previousReading',
      header: t('columns.prevReading'),
      align: 'right',
      cell: (i) => {
        const v = i.getValue<number | null>();
        return v !== null && v !== undefined ? v.toLocaleString() : '—';
      },
    },
    {
      accessorKey: 'currentReading',
      header: t('columns.currReading'),
      align: 'right',
      cell: (i) => {
        const v = i.getValue<number | null>();
        return v !== null && v !== undefined ? v.toLocaleString() : '—';
      },
    },
    {
      accessorKey: 'quantity',
      header: t('columns.quantity'),
      align: 'right',
      cell: (i) => {
        const q = i.getValue<number | null>();
        if (q === null || q === undefined) return '—';
        const unit = i.row.original.unitLabel ? ` ${i.row.original.unitLabel}` : '';
        return `${q.toLocaleString()}${unit}`;
      },
    },
    {
      accessorKey: 'unitRateCents',
      header: t('columns.unitRate'),
      align: 'right',
      cell: (i) => {
        const rate = i.getValue<number | null>();
        return rate !== null && rate !== undefined ? formatMoney(rate) : '—';
      },
    },
    {
      accessorKey: 'amountCents',
      header: t('columns.amount'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildInvoiceTaxColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<InvoiceTaxDetailRow, unknown>> {
  return [
    { accessorKey: 'periodMonth', header: t('columns.period') },
    {
      accessorKey: 'roomNumber',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 145,
      cell: (i) =>
        `${i.row.original.buildingCode} · ${formatFloorShortCode(i.row.original.floor)} #${i.getValue<string>()}`,
    },
    { accessorKey: 'tenantName', header: t('columns.tenant'), truncate: true, maxWidth: 135 },
    {
      accessorKey: 'baseRentCents',
      header: t('columns.baseRent'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'vatCents',
      header: t('columns.vat'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'withholdingCents',
      header: t('columns.withholding'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'utilitiesTotalCents',
      header: t('columns.utilities'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'amountCents',
      header: t('columns.billed'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'paidCents',
      header: t('columns.paid'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'outstandingCents',
      header: t('columns.outstanding'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'status',
      header: t('columns.status'),
      cell: (i) => <StatusChip status={i.getValue<string>()} />,
    },
  ];
}

export function buildOccupancyReportColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<OccupancyReportRow, unknown>> {
  return [
    { accessorKey: 'buildingCode', header: t('columns.code') },
    { accessorKey: 'buildingName', header: t('columns.building'), truncate: true, maxWidth: 180 },
    { accessorKey: 'totalRooms', header: t('columns.total'), align: 'right' },
    { accessorKey: 'occupiedRooms', header: t('columns.occupied'), align: 'right' },
    { accessorKey: 'vacantRooms', header: t('columns.vacant'), align: 'right' },
    { accessorKey: 'maintenanceRooms', header: t('columns.maintenanceShort'), align: 'right' },
    {
      accessorKey: 'occupancyRatePercent',
      header: t('columns.occupancyPct'),
      align: 'right',
      cell: (i) => `${i.getValue<number>()}%`,
    },
    {
      accessorKey: 'totalSizeSqm',
      header: t('columns.totalSqm'),
      align: 'right',
      cell: (i) => i.getValue<number>().toLocaleString(),
    },
    {
      accessorKey: 'monthlyPotentialCents',
      header: t('columns.potentialRent'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'activeContractRentCents',
      header: t('columns.activeMonthlyRent'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildUnitPerformanceColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
  formatRoomType?: (roomType: string) => string,
): Array<DataTableColumn<UnitPerformanceRow, unknown>> {
  return [
    {
      accessorKey: 'roomNumber',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 145,
      cell: (i) =>
        `${i.row.original.buildingCode} · ${formatFloorShortCode(i.row.original.floor)} #${i.getValue<string>()}`,
    },
    {
      accessorKey: 'roomType',
      header: t('columns.roomType'),
      truncate: true,
      maxWidth: 95,
      cell: (i) => {
        const roomType = i.getValue<string>();
        return formatRoomType ? formatRoomType(roomType) : roomType;
      },
    },
    {
      accessorKey: 'sizeSqm',
      header: t('columns.sizeSqm'),
      align: 'right',
      cell: (i) => {
        const val = i.getValue<number | null>();
        return val !== null && val !== undefined ? `${val}` : '—';
      },
    },
    {
      accessorKey: 'monthlyRateCents',
      header: t('columns.monthlyRate'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'ratePerSqmCents',
      header: t('columns.ratePerSqm'),
      align: 'right',
      cell: (i) => {
        const val = i.getValue<number | null>();
        return val !== null && val !== undefined ? formatMoney(val) : '—';
      },
    },
    {
      accessorKey: 'status',
      header: t('columns.status'),
      cell: (i) => <StatusChip status={i.getValue<string>()} />,
    },
    {
      accessorKey: 'activeTenantName',
      header: t('columns.activeTenant'),
      truncate: true,
      maxWidth: 135,
      cell: (i) => i.getValue<string | null>() ?? '—',
    },
    {
      accessorKey: 'billedCents',
      header: t('columns.billed'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'utilitiesBilledCents',
      header: t('columns.utilities'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'collectedCents',
      header: t('columns.collected'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'outstandingCents',
      header: t('columns.outstanding'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildAccountStatementColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<AccountStatementRow, unknown>> {
  return [
    {
      accessorKey: 'entryDate',
      header: t('columns.entryDate'),
      cell: (i) => formatDisplayDate(i.getValue<string>()),
    },
    { accessorKey: 'periodOrRef', header: t('columns.refPeriod') },
    {
      accessorKey: 'entryCategory',
      header: t('columns.type'),
      cell: (i) => {
        const cat = i.getValue<string>();
        return cat === 'CHARGE' ? (
          <Chip size="small" variant="outlined" label={translateKnownStatus(t, 'CHARGE')} />
        ) : (
          <StatusChip status={cat} />
        );
      },
    },
    {
      accessorKey: 'roomNumber',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 135,
      cell: (i) => `${i.row.original.buildingCode} · #${i.getValue<string>()}`,
    },
    { accessorKey: 'tenantName', header: t('columns.tenant'), truncate: true, maxWidth: 130 },
    {
      accessorKey: 'methodOrStatus',
      header: t('columns.methodStatus'),
      cell: (i) => translateKnownStatus(t, i.getValue<string>()),
    },
    { accessorKey: 'description', header: t('columns.description'), truncate: true, maxWidth: 165 },
    {
      accessorKey: 'debitCents',
      header: t('columns.debit'),
      align: 'right',
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? formatMoney(v) : '—';
      },
    },
    {
      accessorKey: 'creditCents',
      header: t('columns.credit'),
      align: 'right',
      cell: (i) => {
        const v = i.getValue<number>();
        return v > 0 ? formatMoney(v) : '—';
      },
    },
    {
      accessorKey: 'runningBalanceCents',
      header: t('columns.runningBalance'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildOverdueReportColumns(
  onOverdueWordNotice: (leaseId: string) => void,
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<OverdueBalanceRow, unknown>> {
  return [
    { accessorKey: 'leaseNumber', header: t('columns.lease') },
    {
      accessorKey: 'buildingName',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 165,
      cell: (i) =>
        `${i.getValue<string>()} · ${formatFloorShortCode(i.row.original.floor)} #${i.row.original.roomNumber}`,
    },
    { accessorKey: 'tenantName', header: t('columns.tenant'), truncate: true, maxWidth: 145 },
    { accessorKey: 'tenantPhone', header: t('columns.phone') },
    { accessorKey: 'overdueChargeCount', header: t('columns.periods'), align: 'right' },
    {
      accessorKey: 'earliestDueDate',
      header: t('columns.earliestDue'),
      cell: (i) => formatDisplayDate(i.getValue<string>()),
    },
    {
      accessorKey: 'agingBucket',
      header: t('columns.agingBucket'),
      cell: (i) => (
        <Chip
          size="small"
          color={i.row.original.daysOverdue > 60 ? 'error' : 'warning'}
          variant="outlined"
          label={`${i.row.original.daysOverdue}d (${i.getValue<string>()})`}
        />
      ),
    },
    {
      accessorKey: 'overdueAmountCents',
      header: t('columns.overdue'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      id: 'notice',
      header: t('columns.wordNotice'),
      enableSorting: false,
      cell: (info) => (
        <Button
          size="small"
          startIcon={<DescriptionOutlinedIcon />}
          onClick={() => onOverdueWordNotice(info.row.original.leaseId)}
        >
          {t('columns.wordNoticeButton')}
        </Button>
      ),
    },
  ];
}

export function buildExpenseReportColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<ExpenseStatementRow, unknown>> {
  return [
    { accessorKey: 'category', header: t('columns.category'), truncate: true, maxWidth: 240 },
    { accessorKey: 'expenseCount', header: t('columns.entries'), align: 'right' },
    {
      accessorKey: 'totalAmountCents',
      header: t('columns.total'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildExpenseLedgerColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<ExpenseLedgerRow, unknown>> {
  return [
    { accessorKey: 'expenseNumber', header: t('columns.expenseNumber') },
    {
      accessorKey: 'expenseDate',
      header: t('columns.expenseDate'),
      cell: (i) => formatDisplayDate(i.getValue<string>()),
    },
    { accessorKey: 'buildingName', header: t('columns.building'), truncate: true, maxWidth: 145 },
    { accessorKey: 'category', header: t('columns.category'), truncate: true, maxWidth: 120 },
    { accessorKey: 'title', header: t('columns.title'), truncate: true, maxWidth: 185 },
    {
      accessorKey: 'vendor',
      header: t('columns.vendor'),
      truncate: true,
      maxWidth: 130,
      cell: (i) => i.getValue<string | null>() ?? '—',
    },
    {
      accessorKey: 'receiptRef',
      header: t('columns.receiptRef'),
      truncate: true,
      maxWidth: 110,
      cell: (i) => i.getValue<string | null>() ?? '—',
    },
    {
      accessorKey: 'amountCents',
      header: t('columns.amount'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildTenantRosterColumns(
  onLeaseAgreementWord: (leaseId: string) => void,
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<TenantRosterRow, unknown>> {
  return [
    {
      accessorKey: 'fullName',
      header: t('columns.tenant'),
      truncate: true,
      maxWidth: 155,
      cell: (i) => (
        <Stack spacing={0}>
          <Typography variant="body2" noWrap>
            {i.getValue<string>()}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            {i.row.original.phone}
          </Typography>
        </Stack>
      ),
    },
    {
      accessorKey: 'buildingName',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 175,
      cell: (i) => {
        const r = i.row.original;
        const area = r.sizeSqm !== null ? ` · ${r.sizeSqm}m²` : '';
        return `${r.buildingName} · ${formatFloorShortCode(r.floor)} #${r.roomNumber}${area}`;
      },
    },
    {
      accessorKey: 'leaseNumber',
      header: t('columns.lease'),
      cell: (i) => {
        const r = i.row.original;
        return (
          <Stack spacing={0.25}>
            <Typography variant="body2">{r.leaseNumber}</Typography>
            {r.renewalCount > 0 ? (
              <Chip
                size="small"
                variant="outlined"
                color="secondary"
                label={t('columns.renewalsBadge', { count: r.renewalCount })}
              />
            ) : null}
          </Stack>
        );
      },
    },
    {
      accessorKey: 'leaseStatus',
      header: t('columns.leaseStatus'),
      cell: (i) => <StatusChip status={i.getValue<string>()} />,
    },
    {
      accessorKey: 'monthlyRentCents',
      header: t('columns.monthlyRent'),
      align: 'right',
      cell: (i) => {
        const r = i.row.original;
        return (
          <Stack spacing={0}>
            <Typography variant="body2">{formatMoney(r.monthlyRentCents)}</Typography>
            {r.renewalCount > 0 ? (
              <Typography variant="caption" color="text.secondary">
                {t('columns.initialRentShort', {
                  amount: formatMoney(r.initialMonthlyRentCents),
                })}
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
    {
      accessorKey: 'totalBilledCents',
      header: t('columns.billed'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'balanceCents',
      header: t('columns.balance'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'leaseEndDate',
      header: t('columns.leaseEnd'),
      cell: (i) => {
        const dual = formatDualCalendarDate(i.getValue<string>(), 'en');
        return (
          <Stack spacing={0}>
            <Typography variant="body2">{dual.gc}</Typography>
            {dual.ec ? (
              <Typography variant="caption" color="text.secondary">
                {dual.ec} EC
              </Typography>
            ) : null}
          </Stack>
        );
      },
    },
    {
      id: 'agreement',
      header: t('columns.wordNotice'),
      enableSorting: false,
      cell: (info) => (
        <Button
          size="small"
          startIcon={<DescriptionOutlinedIcon />}
          onClick={() => onLeaseAgreementWord(info.row.original.leaseId)}
        >
          {t('columns.wordAgreementButton')}
        </Button>
      ),
    },
  ];
}

export function buildLeaseRenewalHistoryColumns(
  onLeaseAgreementWord: (leaseId: string) => void,
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<LeaseRenewalHistoryRow, unknown>> {
  return [
    { accessorKey: 'leaseNumber', header: t('columns.lease') },
    {
      accessorKey: 'tenantName',
      header: t('columns.tenant'),
      truncate: true,
      maxWidth: 155,
    },
    {
      accessorKey: 'buildingName',
      header: t('columns.unit'),
      truncate: true,
      maxWidth: 165,
      cell: (i) => {
        const r = i.row.original;
        return `${r.buildingName} · ${formatFloorShortCode(r.floor)} #${r.roomNumber}`;
      },
    },
    {
      accessorKey: 'renewedAt',
      header: t('columns.renewedOn'),
      cell: (i) => formatDisplayDate(i.getValue<string>()),
    },
    {
      accessorKey: 'newEndDate',
      header: t('columns.extendedTerm'),
      cell: (i) => {
        const r = i.row.original;
        return `${formatDisplayDate(r.previousEndDate)} → ${formatDisplayDate(r.newEndDate)}`;
      },
    },
    {
      accessorKey: 'previousMonthlyRentCents',
      header: t('columns.previousRent'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'newMonthlyRentCents',
      header: t('columns.newRent'),
      align: 'right',
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'rentChangeCents',
      header: t('columns.rentChange'),
      align: 'right',
      cell: (i) => {
        const delta = i.getValue<number>();
        if (delta === 0) return '—';
        return (
          <Chip
            size="small"
            variant="outlined"
            color={delta > 0 ? 'info' : 'warning'}
            label={`${delta > 0 ? '+' : '-'}${formatMoney(Math.abs(delta))}`}
          />
        );
      },
    },
    {
      accessorKey: 'notes',
      header: t('columns.renewalNotes'),
      truncate: true,
      maxWidth: 180,
      cell: (i) => i.getValue<string | null>() ?? '—',
    },
    {
      id: 'agreement',
      header: t('columns.wordNotice'),
      enableSorting: false,
      cell: (info) => (
        <Button
          size="small"
          startIcon={<DescriptionOutlinedIcon />}
          onClick={() => onLeaseAgreementWord(info.row.original.leaseId)}
        >
          {t('columns.wordAgreementButton')}
        </Button>
      ),
    },
  ];
}
