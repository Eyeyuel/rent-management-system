import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { Button } from '@mui/material';
import type {
  CollectionSummaryRow,
  ExpenseStatementRow,
  OccupancyReportRow,
  OverdueBalanceRow,
  TenantRosterRow,
} from '@rent/shared-types';
import { formatDisplayDate } from '@rent/shared-utils';
import type { TFunction } from 'i18next';
import type { DataTableColumn } from '../../components/index.ts';

type FormatMoneyFn = (cents: number) => string;

export function buildCollectionReportColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<CollectionSummaryRow, unknown>> {
  return [
    { accessorKey: 'buildingCode', header: t('columns.code') },
    { accessorKey: 'buildingName', header: t('columns.building'), truncate: true, maxWidth: 200 },
    {
      accessorKey: 'billedCents',
      header: t('columns.billed'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'collectedCents',
      header: t('columns.collected'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'outstandingCents',
      header: t('columns.outstanding'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'collectionRatePercent',
      header: t('columns.ratePct'),
      cell: (i) => `${i.getValue<number>()}%`,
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
    { accessorKey: 'buildingName', header: t('columns.building'), truncate: true, maxWidth: 150 },
    { accessorKey: 'roomNumber', header: t('columns.room') },
    { accessorKey: 'tenantName', header: t('columns.tenant'), truncate: true, maxWidth: 170 },
    { accessorKey: 'tenantPhone', header: t('columns.phone') },
    { accessorKey: 'overdueChargeCount', header: t('columns.periods') },
    {
      accessorKey: 'overdueAmountCents',
      header: t('columns.overdue'),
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

export function buildOccupancyReportColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<OccupancyReportRow, unknown>> {
  return [
    { accessorKey: 'buildingCode', header: t('columns.code') },
    { accessorKey: 'buildingName', header: t('columns.building'), truncate: true, maxWidth: 190 },
    { accessorKey: 'totalRooms', header: t('columns.total') },
    { accessorKey: 'occupiedRooms', header: t('columns.occupied') },
    { accessorKey: 'vacantRooms', header: t('columns.vacant') },
    { accessorKey: 'maintenanceRooms', header: t('columns.maintenanceShort') },
    {
      accessorKey: 'occupancyRatePercent',
      header: t('columns.occupancyPct'),
      cell: (i) => `${i.getValue<number>()}%`,
    },
    {
      accessorKey: 'activeContractRentCents',
      header: t('columns.activeMonthlyRent'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildExpenseReportColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<ExpenseStatementRow, unknown>> {
  return [
    { accessorKey: 'category', header: t('columns.category'), truncate: true, maxWidth: 220 },
    { accessorKey: 'expenseCount', header: t('columns.entries') },
    {
      accessorKey: 'totalAmountCents',
      header: t('columns.total'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
  ];
}

export function buildTenantRosterColumns(
  t: TFunction<'reports'>,
  formatMoney: FormatMoneyFn,
): Array<DataTableColumn<TenantRosterRow, unknown>> {
  return [
    { accessorKey: 'fullName', header: t('columns.tenant'), truncate: true, maxWidth: 165 },
    { accessorKey: 'phone', header: t('columns.phone') },
    { accessorKey: 'buildingName', header: t('columns.building'), truncate: true, maxWidth: 150 },
    { accessorKey: 'roomNumber', header: t('columns.room') },
    { accessorKey: 'leaseNumber', header: t('columns.lease') },
    {
      accessorKey: 'monthlyRentCents',
      header: t('columns.monthlyRent'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'balanceCents',
      header: t('columns.balance'),
      cell: (i) => formatMoney(i.getValue<number>()),
    },
    {
      accessorKey: 'leaseEndDate',
      header: t('columns.leaseEnd'),
      cell: (i) => formatDisplayDate(i.getValue<string>()),
    },
  ];
}
