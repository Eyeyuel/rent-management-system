import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { Button } from '@mui/material';
import type {
  CollectionSummaryRow,
  ExpenseStatementRow,
  OccupancyReportRow,
  OverdueBalanceRow,
  TenantRosterRow,
} from '@rent/shared-types';
import { formatCents, formatDisplayDate } from '@rent/shared-utils';
import type { LegacyColumnDef } from '@tanstack/react-table/legacy';

export const COLLECTION_REPORT_COLUMNS: Array<LegacyColumnDef<CollectionSummaryRow, unknown>> = [
  { accessorKey: 'buildingCode', header: 'Code' },
  { accessorKey: 'buildingName', header: 'Building' },
  {
    accessorKey: 'billedCents',
    header: 'Billed',
    cell: (i) => formatCents(i.getValue<number>()),
  },
  {
    accessorKey: 'collectedCents',
    header: 'Collected',
    cell: (i) => formatCents(i.getValue<number>()),
  },
  {
    accessorKey: 'outstandingCents',
    header: 'Outstanding',
    cell: (i) => formatCents(i.getValue<number>()),
  },
  {
    accessorKey: 'collectionRatePercent',
    header: 'Rate %',
    cell: (i) => `${i.getValue<number>()}%`,
  },
];

export function buildOverdueReportColumns(
  onOverdueWordNotice: (leaseId: string) => void,
): Array<LegacyColumnDef<OverdueBalanceRow, unknown>> {
  return [
    { accessorKey: 'leaseNumber', header: 'Lease #' },
    { accessorKey: 'buildingName', header: 'Building' },
    { accessorKey: 'roomNumber', header: 'Room' },
    { accessorKey: 'tenantName', header: 'Tenant' },
    { accessorKey: 'tenantPhone', header: 'Phone' },
    { accessorKey: 'overdueChargeCount', header: 'Periods' },
    {
      accessorKey: 'overdueAmountCents',
      header: 'Overdue',
      cell: (i) => formatCents(i.getValue<number>()),
    },
    {
      id: 'notice',
      header: 'Word Notice',
      enableSorting: false,
      cell: (info) => (
        <Button
          size="small"
          startIcon={<DescriptionOutlinedIcon />}
          onClick={() => onOverdueWordNotice(info.row.original.leaseId)}
        >
          Notice (.docx)
        </Button>
      ),
    },
  ];
}

export const OCCUPANCY_REPORT_COLUMNS: Array<LegacyColumnDef<OccupancyReportRow, unknown>> = [
  { accessorKey: 'buildingCode', header: 'Code' },
  { accessorKey: 'buildingName', header: 'Building' },
  { accessorKey: 'totalRooms', header: 'Total' },
  { accessorKey: 'occupiedRooms', header: 'Occupied' },
  { accessorKey: 'vacantRooms', header: 'Vacant' },
  { accessorKey: 'maintenanceRooms', header: 'Maint.' },
  {
    accessorKey: 'occupancyRatePercent',
    header: 'Occupancy %',
    cell: (i) => `${i.getValue<number>()}%`,
  },
  {
    accessorKey: 'activeContractRentCents',
    header: 'Active Monthly Rent',
    cell: (i) => formatCents(i.getValue<number>()),
  },
];

export const EXPENSE_REPORT_COLUMNS: Array<LegacyColumnDef<ExpenseStatementRow, unknown>> = [
  { accessorKey: 'category', header: 'Category' },
  { accessorKey: 'expenseCount', header: 'Entries' },
  {
    accessorKey: 'totalAmountCents',
    header: 'Total',
    cell: (i) => formatCents(i.getValue<number>()),
  },
];

export const TENANT_ROSTER_COLUMNS: Array<LegacyColumnDef<TenantRosterRow, unknown>> = [
  { accessorKey: 'fullName', header: 'Tenant' },
  { accessorKey: 'phone', header: 'Phone' },
  { accessorKey: 'buildingName', header: 'Building' },
  { accessorKey: 'roomNumber', header: 'Room' },
  { accessorKey: 'leaseNumber', header: 'Lease #' },
  {
    accessorKey: 'monthlyRentCents',
    header: 'Monthly Rent',
    cell: (i) => formatCents(i.getValue<number>()),
  },
  {
    accessorKey: 'balanceCents',
    header: 'Balance',
    cell: (i) => formatCents(i.getValue<number>()),
  },
  {
    accessorKey: 'leaseEndDate',
    header: 'Lease End',
    cell: (i) => formatDisplayDate(i.getValue<string>()),
  },
];
