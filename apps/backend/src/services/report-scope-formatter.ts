import type { AppLanguage, OverdueAgingBucket, ReportsOverview } from '@rent/shared-types';
import { formatFloorDisplayName } from '@rent/shared-utils';
import { getBackendTranslations } from '../common/i18n/backend-i18n.js';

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

export function formatPeriodLabel(overview: ReportsOverview): string {
  return overview.fromMonth === overview.toMonth
    ? overview.fromMonth
    : `${overview.fromMonth} – ${overview.toMonth}`;
}

export function buildScopeMetaPairs(
  overview: ReportsOverview,
  locale: AppLanguage,
): Array<[string, string]> {
  const dict = getBackendTranslations(locale);
  const { appliedFilters: f, filterOptions: opts } = overview;
  const pairs: Array<[string, string]> = [[dict.periodRangeLabel, formatPeriodLabel(overview)]];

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
