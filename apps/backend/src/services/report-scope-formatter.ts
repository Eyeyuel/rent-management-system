import type {
  AppLanguage,
  DetailedAccrualReport,
  ManagementReportKind,
  ManagementReportsOverview,
  OverdueAgingBucket,
  ReportsOverview,
} from '@rent/shared-types';
import { buildExportFileName, formatFloorDisplayName } from '@rent/shared-utils';
import type { ReportKind } from '@rent/shared-validation';
import { getBackendTranslations } from '../common/i18n/backend-i18n.js';

const DOMAIN_REPORT_DOC_TYPES: Record<ReportKind, { label: string; snapshotOnly?: boolean }> = {
  'collection-summary': { label: 'Rent-Collection' },
  'utility-usage': { label: 'Utility-Usage' },
  'invoice-tax-detail': { label: 'Invoices-Taxes' },
  'overdue-balances': { label: 'Overdue-Balances' },
  'building-occupancy': { label: 'Building-Occupancy', snapshotOnly: true },
  'account-statement': { label: 'Account-Statement' },
  'expense-statement': { label: 'Expense-Statement' },
  'tenant-roster': { label: 'Tenant-Roster', snapshotOnly: true },
};

export function buildDomainReportFileName(
  kind: ReportKind,
  overview: ReportsOverview,
  locale: AppLanguage,
  ext: '.pdf' | '.xlsx',
): string {
  const { appliedFilters: f, filterOptions: opts } = overview;
  const spec = DOMAIN_REPORT_DOC_TYPES[kind];
  const building = f.buildingId
    ? opts.buildings.find((b) => b.id === f.buildingId)?.name
    : undefined;
  const buildingSegment = building || 'All-Buildings';

  const extraScopes: string[] = [];
  if (f.tenantId) {
    const tenant = opts.tenants.find((t) => t.id === f.tenantId)?.fullName;
    if (tenant) {
      extraScopes.push(tenant);
    }
  }
  if (f.roomId) {
    const room = opts.rooms.find((r) => r.id === f.roomId)?.roomNumber;
    if (room) {
      extraScopes.push(`Rm${room}`);
    }
  }
  if (f.floor !== undefined) {
    extraScopes.push(`Floor-${f.floor}`);
  }

  const periodSegment = spec.snapshotOnly
    ? overview.generatedAt.slice(0, 10)
    : f.allTime
      ? 'All-Time'
      : overview.fromMonth === overview.toMonth
        ? overview.fromMonth
        : `${overview.fromMonth}-to-${overview.toMonth}`;

  return buildExportFileName(
    [spec.label, buildingSegment, ...extraScopes, periodSegment, locale],
    ext,
  );
}

export function buildManagementReportFileName(
  kind: ManagementReportKind,
  data: ManagementReportsOverview,
  locale: AppLanguage,
  ext: '.pdf' | '.xlsx' | '.docx',
): string {
  const building = data.selectedBuildingId
    ? data.availableBuildings.find((b) => b.id === data.selectedBuildingId)?.name
    : undefined;
  const buildingSegment = building || 'All-Buildings';

  switch (kind) {
    case 'uncollected-accrual':
      return buildExportFileName(
        ['Uncollected-Accrual', buildingSegment, `as-of-${data.asOfDate}`, locale],
        ext,
      );
    case 'rent-collected':
      return buildExportFileName(
        [
          'Rent-Collected',
          buildingSegment,
          `${data.collectedFromDate}-to-${data.collectedToDate}`,
          locale,
        ],
        ext,
      );
    case 'expected-vs-collected':
      return buildExportFileName(
        ['Expected-vs-Collected', buildingSegment, data.expectedMonth, locale],
        ext,
      );
  }
}

export function buildDetailedAccrualFileName(
  data: DetailedAccrualReport,
  locale: AppLanguage,
  ext: '.pdf' | '.xlsx' | '.docx',
): string {
  const building = data.selectedBuildingId
    ? data.availableBuildings.find((b) => b.id === data.selectedBuildingId)?.name
    : undefined;
  const buildingSegment = building || 'All-Buildings';
  const extras: string[] = [];
  if (data.selectedFloor !== null) {
    extras.push(`Floor-${data.selectedFloor}`);
  }
  if (data.litigationScope === 'only') {
    extras.push('Litigation-Only');
  } else if (data.litigationScope === 'exclude') {
    extras.push('Excl-Litigation');
  }

  return buildExportFileName(
    ['Detailed-Accrual', buildingSegment, ...extras, `as-of-${data.asOfDate}`, locale],
    ext,
  );
}

export function computeOverdueDaysAndBucket(
  earliestDueDate: Date,
  now: Date,
): { daysOverdue: number; agingBucket: OverdueAgingBucket } {
  const daysOverdue = Math.max(
    1,
    Math.floor((now.getTime() - earliestDueDate.getTime()) / (1000 * 60 * 60 * 24)),
  );
  let agingBucket: OverdueAgingBucket = '90+';
  if (daysOverdue <= 30) agingBucket = '1-30';
  else if (daysOverdue <= 60) agingBucket = '31-60';
  else if (daysOverdue <= 90) agingBucket = '61-90';
  return { daysOverdue, agingBucket };
}

export function formatPeriodLabel(overview: ReportsOverview, locale: AppLanguage = 'en'): string {
  const baseRange =
    overview.fromMonth === overview.toMonth
      ? overview.fromMonth
      : `${overview.fromMonth} – ${overview.toMonth}`;
  if (overview.appliedFilters.allTime) {
    const dict = getBackendTranslations(locale);
    return `${dict.allTimeLabel} (${baseRange})`;
  }
  return baseRange;
}

export function buildScopeMetaPairs(
  overview: ReportsOverview,
  locale: AppLanguage,
): Array<[string, string]> {
  const dict = getBackendTranslations(locale);
  const { appliedFilters: f, filterOptions: opts } = overview;
  const pairs: Array<[string, string]> = [
    [dict.periodRangeLabel, formatPeriodLabel(overview, locale)],
  ];

  const building = f.buildingId ? opts.buildings.find((b) => b.id === f.buildingId) : undefined;
  if (building) {
    pairs.push([dict.scopeFilters.building, `${building.name} (${building.code})`]);
  }
  if (f.floor !== undefined) {
    pairs.push([dict.scopeFilters.floor, formatFloorDisplayName(f.floor, locale)]);
  }
  const room = f.roomId ? opts.rooms.find((r) => r.id === f.roomId) : undefined;
  if (room) {
    pairs.push([
      dict.scopeFilters.room,
      `${room.roomNumber} (${dict.roomTypeMap[room.roomType] ?? room.roomType})`,
    ]);
  }
  const tenant = f.tenantId ? opts.tenants.find((t) => t.id === f.tenantId) : undefined;
  if (tenant) {
    pairs.push([dict.scopeFilters.tenant, tenant.fullName]);
  }
  const lease = f.leaseId ? opts.leases.find((l) => l.id === f.leaseId) : undefined;
  if (lease) {
    pairs.push([dict.scopeFilters.lease, `${lease.leaseNumber} — ${lease.tenantName}`]);
  }
  if (f.utilityName) {
    pairs.push([dict.scopeFilters.utility, f.utilityName]);
  }
  if (f.leaseStatus) {
    pairs.push([dict.scopeFilters.leaseStatus, dict.statusMap[f.leaseStatus] ?? f.leaseStatus]);
  }

  return pairs;
}
