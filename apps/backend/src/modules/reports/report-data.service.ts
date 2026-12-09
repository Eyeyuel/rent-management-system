import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  AccountStatementRow,
  CollectionSummaryRow,
  ExpenseLedgerRow,
  ExpenseStatementRow,
  InvoiceTaxDetailRow,
  LeaseRenewalHistoryRow,
  LeaseRenewalRecord,
  OccupancyReportRow,
  OverdueBalanceRow,
  ReportAppliedFilters,
  ReportFilterOptions,
  ReportMonthlyTrendPoint,
  ReportsOverview,
  ReportsSummaryMetrics,
  TenantRosterRow,
  UnitPerformanceRow,
  UtilitySubtotalRow,
  UtilityUsageReportRow,
} from '@rent/shared-types';
import type { ReportFilterInput } from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { SampleReportData } from '../../services/report-document.types.js';
import { computeOverdueDaysAndBucket } from '../../services/report-scope-formatter.js';
import { getEndOfUtcDay } from '../leases/lease-charges.helper.js';

export interface LeaseNoticeUtilityItem {
  name: string;
  lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE';
  billingMode: 'FIXED' | 'PER_SQM';
  fixedAmountCents: number;
  unitLabel: string | null;
  unitRateCents: number;
}

export interface LeaseNoticeData {
  leaseId: string;
  leaseNumber: string;
  generatedAt: string;
  generatedBy: string;
  buildingName: string;
  buildingAddress: string;
  roomNumber: string;
  roomType: string;
  floor: number;
  sizeSqm: number | null;
  tenantName: string;
  tenantAmharicName?: string | null;
  tenantBrandName?: string | null;
  tenantTinNumber?: string | null;
  tenantContactPerson?: string | null;
  tenantPhone: string;
  tenantSecondaryPhone?: string | null;
  tenantEmail: string | null;
  tenantIdNumber: string | null;
  startDate: string;
  endDate: string;
  initialEndDate?: string;
  monthlyRentCents: number;
  initialMonthlyRentCents?: number;
  depositCents: number;
  billingDay: number;
  paymentFrequencyMonths?: number;
  vatEnabled: boolean;
  withholdingRateBps: number;
  utilities: LeaseNoticeUtilityItem[];
  renewals?: LeaseRenewalRecord[];
  totalChargedCents: number;
  totalPaidCents: number;
  balanceCents: number;
  overdueCharges: Array<{
    periodMonth: string;
    dueDate: string;
    amountCents: number;
    paidCents: number;
    outstandingCents: number;
  }>;
}

function buildMonthBounds(
  fromMonth: string,
  toMonth: string,
): { fromMonth: string; toMonth: string; fromStart: Date; toEnd: Date } {
  const [fromYear, fromM] = fromMonth.split('-').map(Number);
  const [toYear, toM] = toMonth.split('-').map(Number);

  const fromStart = new Date(Date.UTC(fromYear!, fromM! - 1, 1, 0, 0, 0, 0));
  const toEnd = new Date(Date.UTC(toYear!, toM!, 0, 23, 59, 59, 999));

  return { fromMonth, toMonth, fromStart, toEnd };
}

function resolvePeriodRange(filter: ReportFilterInput): {
  fromMonth: string;
  toMonth: string;
  fromStart: Date;
  toEnd: Date;
} {
  const fallbackMonth = new Date().toISOString().slice(0, 7);
  const rawFrom = filter.fromMonth || filter.month || fallbackMonth;
  const rawTo = filter.toMonth || filter.month || rawFrom;
  const [fromMonth, toMonth] = rawFrom <= rawTo ? [rawFrom, rawTo] : [rawTo, rawFrom];
  return buildMonthBounds(fromMonth, toMonth);
}

function formatRatioPercent(numerator: number, denominator: number): number | null {
  if (denominator <= 0) {
    return null;
  }
  return Math.round((numerator / denominator) * 1000) / 10;
}

function enumerateMonthsBetween(fromMonth: string, toMonth: string): string[] {
  const [fromY, fromM] = fromMonth.split('-').map(Number);
  const [toY, toM] = toMonth.split('-').map(Number);
  if (!fromY || !fromM || !toY || !toM || fromMonth > toMonth) {
    return fromMonth <= toMonth ? [fromMonth] : [];
  }
  const result: string[] = [];
  let y = fromY;
  let m = fromM;
  while (y < toY || (y === toY && m <= toM)) {
    result.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return result;
}

function buildMonthlyTrend(
  fromMonth: string,
  toMonth: string,
  invoiceTaxDetails: InvoiceTaxDetailRow[],
  expenseEntries: ExpenseLedgerRow[],
): ReportMonthlyTrendPoint[] {
  const map = new Map<string, ReportMonthlyTrendPoint>();
  const ensureBucket = (periodMonth: string): ReportMonthlyTrendPoint => {
    const existing = map.get(periodMonth);
    if (existing) return existing;
    const created: ReportMonthlyTrendPoint = {
      periodMonth,
      baseRentCents: 0,
      vatCents: 0,
      withholdingCents: 0,
      utilitiesTotalCents: 0,
      billedCents: 0,
      collectedCents: 0,
      outstandingCents: 0,
      expensesCents: 0,
      netOperatingCents: 0,
      invoiceCount: 0,
      expenseCount: 0,
    };
    map.set(periodMonth, created);
    return created;
  };

  for (const ym of enumerateMonthsBetween(fromMonth, toMonth)) {
    ensureBucket(ym);
  }

  for (const inv of invoiceTaxDetails) {
    const bucket = ensureBucket(inv.periodMonth);
    bucket.baseRentCents += inv.baseRentCents;
    bucket.vatCents += inv.vatCents;
    bucket.withholdingCents += inv.withholdingCents;
    bucket.utilitiesTotalCents += inv.utilitiesTotalCents;
    bucket.billedCents += inv.amountCents;
    bucket.collectedCents += inv.paidCents;
    bucket.outstandingCents += inv.outstandingCents;
    bucket.invoiceCount += 1;
  }

  for (const exp of expenseEntries) {
    const ym = exp.expenseDate.slice(0, 7);
    const bucket = ensureBucket(ym);
    bucket.expensesCents += exp.amountCents;
    bucket.expenseCount += 1;
  }

  return Array.from(map.values())
    .sort((a, b) => a.periodMonth.localeCompare(b.periodMonth))
    .map((point) => ({
      ...point,
      netOperatingCents: point.collectedCents - point.expensesCents,
    }));
}

/**
 * Retrieves plain JavaScript report datasets from SQLite/Prisma before closing queries.
 */
@Injectable()
export class ReportDataService {
  constructor(private readonly prisma: PrismaService) {}

  async getSampleReportData(generatedBy: string): Promise<SampleReportData> {
    const databaseConfigured = this.prisma.isConfigured();
    let userCount = 0;
    let auditLogCount = 0;

    if (databaseConfigured) {
      const [users, auditLogs] = await Promise.all([
        this.prisma.user.count(),
        this.prisma.auditLog.count(),
      ]);
      userCount = users;
      auditLogCount = auditLogs;
    }

    return {
      generatedAt: new Date().toISOString(),
      generatedBy,
      userCount,
      auditLogCount,
      databaseConfigured,
      items: [
        {
          category: 'Residential Lease',
          description: 'Sample Unit A-101 Monthly Rent',
          units: 1,
          amount: 25000,
        },
        {
          category: 'Commercial Space',
          description: 'Sample Shop G-02 Monthly Rent',
          units: 2,
          amount: 48000,
        },
        {
          category: 'Service Charge',
          description: 'Common Area Maintenance Fee',
          units: 3,
          amount: 9500,
        },
      ],
    };
  }

  private async fetchFilterOptions(buildingId?: string): Promise<ReportFilterOptions> {
    const [buildings, rooms, tenants, leases, utilityConfigs, utilityLineLabels] =
      await Promise.all([
        this.prisma.building.findMany({
          where: { deletedAt: null },
          select: { id: true, code: true, name: true },
          orderBy: [{ code: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.room.findMany({
          where: {
            deletedAt: null,
            building: { deletedAt: null },
            ...(buildingId ? { buildingId } : {}),
          },
          select: { id: true, buildingId: true, floor: true, roomNumber: true, roomType: true },
          orderBy: [{ buildingId: 'asc' }, { floor: 'asc' }, { roomNumber: 'asc' }],
        }),
        this.prisma.tenant.findMany({
          where: {
            deletedAt: null,
            ...(buildingId ? { buildingId } : {}),
          },
          select: { id: true, fullName: true, phone: true },
          orderBy: [{ fullName: 'asc' }],
        }),
        this.prisma.lease.findMany({
          where: {
            deletedAt: null,
            room: {
              deletedAt: null,
              ...(buildingId ? { buildingId } : {}),
            },
          },
          select: {
            id: true,
            leaseNumber: true,
            status: true,
            tenantId: true,
            roomId: true,
            tenant: { select: { fullName: true } },
            room: { select: { buildingId: true, floor: true, roomNumber: true } },
          },
          orderBy: [{ leaseNumber: 'asc' }],
        }),
        this.prisma.leaseUtilityConfig.findMany({
          where: {
            lease: {
              deletedAt: null,
              ...(buildingId ? { room: { buildingId } } : {}),
            },
          },
          select: { name: true },
          distinct: ['name'],
        }),
        this.prisma.chargeLineItem.findMany({
          where: {
            lineType: { in: ['UTILITY', 'SERVICE_FEE'] },
            charge: {
              status: { not: 'VOID' },
              lease: {
                deletedAt: null,
                ...(buildingId ? { room: { buildingId } } : {}),
              },
            },
          },
          select: { label: true },
          distinct: ['label'],
        }),
      ]);

    const floorSet = new Set<number>(rooms.map((r) => r.floor));
    const utilityNameSet = new Set<string>([
      ...utilityConfigs.map((u) => u.name.trim()).filter(Boolean),
      ...utilityLineLabels.map((l) => l.label.trim()).filter(Boolean),
    ]);

    return {
      buildings,
      floors: Array.from(floorSet).sort((a, b) => a - b),
      rooms,
      tenants,
      leases: leases.map((l) => ({
        id: l.id,
        leaseNumber: l.leaseNumber,
        buildingId: l.room.buildingId,
        floor: l.room.floor,
        roomId: l.roomId,
        roomNumber: l.room.roomNumber,
        tenantId: l.tenantId,
        tenantName: l.tenant.fullName,
        status: l.status,
      })),
      utilityNames: Array.from(utilityNameSet).sort((a, b) => a.localeCompare(b)),
    };
  }

  private async resolveAllTimeStartMonth(
    leaseWhere: Prisma.LeaseWhereInput,
    buildingId: string | undefined,
    currentMonth: string,
  ): Promise<string> {
    const currentMonthEnd = buildMonthBounds(currentMonth, currentMonth).toEnd;
    const [earliestCharge, earliestPayment, earliestExpense] = await Promise.all([
      this.prisma.rentCharge.findFirst({
        where: {
          status: { not: 'VOID' },
          periodMonth: { lte: currentMonth },
          lease: leaseWhere,
        },
        select: { periodMonth: true },
        orderBy: { periodMonth: 'asc' },
      }),
      this.prisma.paymentEntry.findFirst({
        where: {
          NOT: [
            { entryType: 'DEPOSIT' as const },
            {
              entryType: 'REVERSAL' as const,
              relatedEntry: { is: { entryType: 'DEPOSIT' as const } },
            },
          ],
          paidAt: { lte: currentMonthEnd },
          lease: leaseWhere,
        },
        select: { paidAt: true },
        orderBy: { paidAt: 'asc' },
      }),
      this.prisma.expense.findFirst({
        where: {
          isVoided: false,
          expenseDate: { lte: currentMonthEnd },
          ...(buildingId ? { buildingId } : {}),
        },
        select: { expenseDate: true },
        orderBy: { expenseDate: 'asc' },
      }),
    ]);

    const candidates: string[] = [];
    if (earliestCharge?.periodMonth) {
      candidates.push(earliestCharge.periodMonth);
    }
    if (earliestPayment?.paidAt) {
      candidates.push(earliestPayment.paidAt.toISOString().slice(0, 7));
    }
    if (earliestExpense?.expenseDate) {
      candidates.push(earliestExpense.expenseDate.toISOString().slice(0, 7));
    }

    const bounded = candidates.filter((m) => /^\d{4}-\d{2}$/.test(m) && m <= currentMonth).sort();
    return bounded[0] ?? currentMonth;
  }

  async getReportsOverview(filter: ReportFilterInput): Promise<ReportsOverview> {
    const now = new Date();
    const currentMonth = now.toISOString().slice(0, 7);
    const utilityFilterLower = filter.utilityName?.trim().toLowerCase() || undefined;
    const hasEntityNarrowing = Boolean(
      filter.floor !== undefined || filter.roomId || filter.tenantId || filter.leaseId,
    );

    const roomWhere = {
      deletedAt: null as null,
      ...(filter.buildingId ? { buildingId: filter.buildingId } : {}),
      ...(filter.floor !== undefined ? { floor: filter.floor } : {}),
      ...(filter.roomId ? { id: filter.roomId } : {}),
    };

    const leaseWhere = {
      deletedAt: null as null,
      ...(filter.leaseId ? { id: filter.leaseId } : {}),
      ...(filter.tenantId ? { tenantId: filter.tenantId } : {}),
      ...(filter.leaseStatus ? { status: filter.leaseStatus } : {}),
      room: roomWhere,
    };

    const { fromMonth, toMonth, fromStart, toEnd } = filter.allTime
      ? buildMonthBounds(
          await this.resolveAllTimeStartMonth(leaseWhere, filter.buildingId, currentMonth),
          currentMonth,
        )
      : resolvePeriodRange(filter);

    const [filterOptions, buildings, matchingLeases, rangePayments] = await Promise.all([
      this.fetchFilterOptions(filter.buildingId),
      this.prisma.building.findMany({
        where: {
          deletedAt: null,
          ...(filter.buildingId ? { id: filter.buildingId } : {}),
        },
        orderBy: [{ code: 'asc' }, { name: 'asc' }],
        include: {
          rooms: {
            where: roomWhere,
            orderBy: [{ floor: 'asc' }, { roomNumber: 'asc' }],
            include: {
              leases: {
                where: {
                  deletedAt: null,
                  ...(filter.leaseId ? { id: filter.leaseId } : {}),
                  ...(filter.tenantId ? { tenantId: filter.tenantId } : {}),
                  ...(filter.leaseStatus ? { status: filter.leaseStatus } : {}),
                },
                include: {
                  tenant: { select: { id: true, fullName: true } },
                  charges: {
                    where: {
                      status: { not: 'VOID' },
                      periodMonth: { gte: fromMonth, lte: toMonth },
                    },
                    include: {
                      payments: { select: { amountCents: true } },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.lease.findMany({
        where: leaseWhere,
        include: {
          tenant: true,
          room: { include: { building: true } },
          utilities: {
            where: { isEnabled: true },
            select: { id: true, billingMode: true, unitLabel: true },
          },
          renewals: {
            include: { performedBy: { select: { fullName: true, username: true } } },
            orderBy: { renewedAt: 'asc' },
          },
          charges: {
            where: { status: { not: 'VOID' } },
            include: {
              payments: { select: { amountCents: true } },
              lineItems: {
                where: { lineType: { in: ['UTILITY', 'SERVICE_FEE'] } },
                include: {
                  leaseUtilityConfig: {
                    select: { billingMode: true, unitLabel: true },
                  },
                },
              },
            },
            orderBy: [{ periodMonth: 'asc' }, { dueDate: 'asc' }],
          },
          payments: {
            where: {
              NOT: [
                { entryType: 'DEPOSIT' as const },
                {
                  entryType: 'REVERSAL' as const,
                  relatedEntry: { is: { entryType: 'DEPOSIT' as const } },
                },
              ],
            },
            select: { amountCents: true, paidAt: true },
          },
        },
        orderBy: [
          { room: { building: { code: 'asc' } } },
          { room: { floor: 'asc' } },
          { room: { roomNumber: 'asc' } },
          { startDate: 'desc' },
        ],
      }),
      this.prisma.paymentEntry.findMany({
        where: {
          NOT: [
            { entryType: 'DEPOSIT' as const },
            {
              entryType: 'REVERSAL' as const,
              relatedEntry: { is: { entryType: 'DEPOSIT' as const } },
            },
          ],
          paidAt: { gte: fromStart, lte: toEnd },
          lease: leaseWhere,
        },
        include: {
          lease: {
            include: {
              tenant: { select: { id: true, fullName: true } },
              room: { include: { building: true } },
            },
          },
        },
        orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    const narrowedBuildingIds = new Set(matchingLeases.map((l) => l.room.buildingId));
    const buildingIdsFromRooms = new Set(
      buildings.flatMap((b) => (b.rooms.length > 0 ? [b.id] : [])),
    );
    const effectiveExpenseBuildingIds =
      filter.buildingId !== undefined
        ? [filter.buildingId]
        : hasEntityNarrowing
          ? Array.from(narrowedBuildingIds.size > 0 ? narrowedBuildingIds : buildingIdsFromRooms)
          : null;

    const expenses = await this.prisma.expense.findMany({
      where: {
        isVoided: false,
        expenseDate: { gte: fromStart, lte: toEnd },
        ...(effectiveExpenseBuildingIds
          ? effectiveExpenseBuildingIds.length > 0
            ? { buildingId: { in: effectiveExpenseBuildingIds } }
            : { buildingId: '__none__' }
          : {}),
      },
      include: {
        building: { select: { id: true, name: true } },
      },
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
    });

    const expensesByBuilding = new Map<string, number>();
    for (const exp of expenses) {
      if (!exp.buildingId) continue;
      expensesByBuilding.set(
        exp.buildingId,
        (expensesByBuilding.get(exp.buildingId) ?? 0) + exp.amountCents,
      );
    }

    const collectionSummary: CollectionSummaryRow[] = [];
    const occupancy: OccupancyReportRow[] = [];
    const unitPerformance: UnitPerformanceRow[] = [];

    for (const building of buildings) {
      const relevantRooms = hasEntityNarrowing
        ? building.rooms.filter((room) => {
            if (filter.tenantId || filter.leaseId || filter.leaseStatus) {
              return room.leases.length > 0;
            }
            return true;
          })
        : building.rooms;

      if (hasEntityNarrowing && relevantRooms.length === 0) {
        continue;
      }

      let baseRentCents = 0;
      let vatCents = 0;
      let withholdingCents = 0;
      let utilitiesTotalCents = 0;
      let billedCents = 0;
      let collectedCents = 0;

      let occupiedRooms = 0;
      let vacantRooms = 0;
      let maintenanceRooms = 0;
      let monthlyPotentialCents = 0;
      let activeContractRentCents = 0;
      let totalSizeSqm = 0;
      let occupiedSizeSqm = 0;

      for (const room of relevantRooms) {
        monthlyPotentialCents += room.monthlyRateCents;
        const sizeVal = room.sizeSqm ?? 0;
        totalSizeSqm += sizeVal;

        if (room.status === 'OCCUPIED') {
          occupiedRooms += 1;
          occupiedSizeSqm += sizeVal;
        } else if (room.status === 'MAINTENANCE') {
          maintenanceRooms += 1;
        } else {
          vacantRooms += 1;
        }

        let roomBilledCents = 0;
        let roomUtilitiesBilledCents = 0;
        let roomCollectedCents = 0;
        let activeTenantName: string | null = null;

        for (const lease of room.leases) {
          if (lease.status === 'ACTIVE') {
            activeContractRentCents += lease.monthlyRentCents;
            activeTenantName = lease.tenant.fullName;
          }
          for (const charge of lease.charges) {
            baseRentCents += charge.baseRentCents;
            vatCents += charge.vatCents;
            withholdingCents += charge.withholdingCents;
            utilitiesTotalCents += charge.utilitiesTotalCents;
            billedCents += charge.amountCents;

            const chargePaid = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
            const boundedPaid = Math.min(charge.amountCents, Math.max(0, chargePaid));
            collectedCents += boundedPaid;

            roomBilledCents += charge.amountCents;
            roomUtilitiesBilledCents += charge.utilitiesTotalCents;
            roomCollectedCents += boundedPaid;
          }
        }

        unitPerformance.push({
          roomId: room.id,
          buildingId: building.id,
          buildingCode: building.code,
          buildingName: building.name,
          floor: room.floor,
          roomNumber: room.roomNumber,
          roomType: room.roomType,
          sizeSqm: room.sizeSqm,
          monthlyRateCents: room.monthlyRateCents,
          ratePerSqmCents:
            room.sizeSqm && room.sizeSqm > 0
              ? Math.round(room.monthlyRateCents / room.sizeSqm)
              : null,
          status: room.status,
          activeTenantName,
          leaseCount: room.leases.length,
          billedCents: roomBilledCents,
          utilitiesBilledCents: roomUtilitiesBilledCents,
          collectedCents: roomCollectedCents,
          outstandingCents: Math.max(0, roomBilledCents - roomCollectedCents),
        });
      }

      const buildingExpenses = expensesByBuilding.get(building.id) ?? 0;
      const totalRooms = relevantRooms.length;
      collectionSummary.push({
        buildingId: building.id,
        buildingName: building.name,
        buildingCode: building.code,
        roomCount: totalRooms,
        baseRentCents,
        vatCents,
        withholdingCents,
        utilitiesTotalCents,
        billedCents,
        collectedCents,
        outstandingCents: Math.max(0, billedCents - collectedCents),
        expensesCents: buildingExpenses,
        netOperatingCents: collectedCents - buildingExpenses,
        collectionRatePercent: formatRatioPercent(collectedCents, billedCents),
      });

      occupancy.push({
        buildingId: building.id,
        buildingName: building.name,
        buildingCode: building.code,
        totalRooms,
        occupiedRooms,
        vacantRooms,
        maintenanceRooms,
        occupancyRatePercent:
          totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 1000) / 10 : 0,
        monthlyPotentialCents,
        activeContractRentCents,
        totalSizeSqm: Math.round(totalSizeSqm * 100) / 100,
        occupiedSizeSqm: Math.round(occupiedSizeSqm * 100) / 100,
      });
    }

    const utilityUsage: UtilityUsageReportRow[] = [];
    const utilityAgg = new Map<string, UtilitySubtotalRow>();
    const invoiceTaxDetails: InvoiceTaxDetailRow[] = [];
    const overdueBalances: OverdueBalanceRow[] = [];
    const tenantRoster: TenantRosterRow[] = [];
    const leaseRenewals: LeaseRenewalHistoryRow[] = [];

    interface RawStatementEvent {
      entryId: string;
      entryDate: string;
      periodOrRef: string;
      entryCategory: AccountStatementRow['entryCategory'];
      buildingCode: string;
      buildingName: string;
      floor: number;
      roomNumber: string;
      leaseId: string;
      leaseNumber: string;
      tenantId: string;
      tenantName: string;
      methodOrStatus: string;
      description: string;
      debitCents: number;
      creditCents: number;
    }

    const rawStatementEvents: RawStatementEvent[] = [];
    const openingBalanceByLease = new Map<string, number>();
    const endOfToday = getEndOfUtcDay(now);

    for (const lease of matchingLeases) {
      const openingChargesCents = lease.charges
        .filter((c) => c.periodMonth < fromMonth)
        .reduce((sum, c) => sum + c.amountCents, 0);
      const openingPaymentsCents = lease.payments
        .filter((p) => p.paidAt < fromStart)
        .reduce((sum, p) => sum + p.amountCents, 0);
      openingBalanceByLease.set(lease.id, openingChargesCents - openingPaymentsCents);

      const totalChargedDueOrPaid = lease.charges
        .filter((c) => c.dueDate <= endOfToday || c.status === 'PAID')
        .reduce((sum, c) => sum + c.amountCents, 0);
      const totalPaidAll = lease.payments.reduce((sum, p) => sum + p.amountCents, 0);
      const balanceCents = totalChargedDueOrPaid - totalPaidAll;

      const firstRenewal = lease.renewals[0];
      const initialMonthlyRentCents =
        firstRenewal?.previousMonthlyRentCents ?? lease.monthlyRentCents;
      const initialEndDate = (firstRenewal?.previousEndDate ?? lease.endDate).toISOString();

      for (const renewal of lease.renewals) {
        leaseRenewals.push({
          renewalId: renewal.id,
          leaseId: lease.id,
          leaseNumber: lease.leaseNumber,
          buildingId: lease.room.buildingId,
          buildingCode: lease.room.building.code,
          buildingName: lease.room.building.name,
          floor: lease.room.floor,
          roomNumber: lease.room.roomNumber,
          sizeSqm: lease.room.sizeSqm,
          tenantId: lease.tenantId,
          tenantName: lease.tenant.fullName,
          tenantPhone: lease.tenant.phone,
          leaseStartDate: lease.startDate.toISOString(),
          previousEndDate: renewal.previousEndDate.toISOString(),
          newEndDate: renewal.newEndDate.toISOString(),
          previousMonthlyRentCents: renewal.previousMonthlyRentCents,
          newMonthlyRentCents: renewal.newMonthlyRentCents,
          rentChangeCents: renewal.newMonthlyRentCents - renewal.previousMonthlyRentCents,
          renewedAt: renewal.renewedAt.toISOString(),
          notes: renewal.notes,
          performedByName: renewal.performedBy?.fullName ?? renewal.performedBy?.username ?? null,
        });
      }

      const showInRoster = filter.leaseStatus ? true : lease.status === 'ACTIVE';
      if (showInRoster) {
        tenantRoster.push({
          tenantId: lease.tenantId,
          leaseId: lease.id,
          fullName: lease.tenant.fullName,
          phone: lease.tenant.phone,
          email: lease.tenant.email,
          buildingName: lease.room.building.name,
          floor: lease.room.floor,
          roomNumber: lease.room.roomNumber,
          roomType: lease.room.roomType,
          sizeSqm: lease.room.sizeSqm,
          leaseNumber: lease.leaseNumber,
          leaseStatus: lease.status,
          startDate: lease.startDate.toISOString(),
          leaseEndDate: lease.endDate.toISOString(),
          initialEndDate,
          monthlyRentCents: lease.monthlyRentCents,
          initialMonthlyRentCents,
          renewalCount: lease.renewals.length,
          vatEnabled: lease.vatEnabled,
          withholdingRateBps: lease.withholdingRateBps,
          utilityCount: lease.utilities.length,
          totalBilledCents: totalChargedDueOrPaid,
          totalPaidCents: totalPaidAll,
          balanceCents,
        });
      }

      const overdueCharges = lease.charges.filter((c) => {
        if (c.status === 'PAID' || c.dueDate > endOfToday) {
          return false;
        }
        const paid = c.payments.reduce((sum, p) => sum + p.amountCents, 0);
        return c.amountCents - paid > 0;
      });

      if (overdueCharges.length > 0) {
        const overdueAmountCents = overdueCharges.reduce((sum, c) => {
          const paid = c.payments.reduce((s, p) => s + p.amountCents, 0);
          return sum + Math.max(0, c.amountCents - paid);
        }, 0);
        const earliest = overdueCharges
          .map((c) => c.dueDate)
          .sort((a, b) => a.getTime() - b.getTime())[0]!;
        const { daysOverdue, agingBucket } = computeOverdueDaysAndBucket(earliest, now);

        overdueBalances.push({
          leaseId: lease.id,
          leaseNumber: lease.leaseNumber,
          buildingName: lease.room.building.name,
          floor: lease.room.floor,
          roomNumber: lease.room.roomNumber,
          tenantName: lease.tenant.fullName,
          tenantPhone: lease.tenant.phone,
          overdueChargeCount: overdueCharges.length,
          earliestDueDate: earliest.toISOString(),
          daysOverdue,
          agingBucket,
          overdueAmountCents,
        });
      }

      for (const charge of lease.charges) {
        if (charge.periodMonth < fromMonth || charge.periodMonth > toMonth) {
          continue;
        }

        const chargePaid = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
        const boundedPaid = Math.min(charge.amountCents, Math.max(0, chargePaid));

        invoiceTaxDetails.push({
          chargeId: charge.id,
          periodMonth: charge.periodMonth,
          cycleMonths: charge.cycleMonths,
          dueDate: charge.dueDate.toISOString(),
          buildingId: lease.room.buildingId,
          buildingCode: lease.room.building.code,
          buildingName: lease.room.building.name,
          floor: lease.room.floor,
          roomId: lease.roomId,
          roomNumber: lease.room.roomNumber,
          tenantId: lease.tenantId,
          tenantName: lease.tenant.fullName,
          leaseId: lease.id,
          leaseNumber: lease.leaseNumber,
          baseRentCents: charge.baseRentCents,
          vatRateBps: charge.vatRateBps,
          vatCents: charge.vatCents,
          withholdingRateBps: charge.withholdingRateBps,
          withholdingCents: charge.withholdingCents,
          utilitiesTotalCents: charge.utilitiesTotalCents,
          amountCents: charge.amountCents,
          paidCents: boundedPaid,
          outstandingCents: Math.max(0, charge.amountCents - boundedPaid),
          status: charge.status,
        });

        rawStatementEvents.push({
          entryId: `chg:${charge.id}`,
          entryDate: charge.dueDate.toISOString(),
          periodOrRef: charge.periodMonth,
          entryCategory: 'CHARGE',
          buildingCode: lease.room.building.code,
          buildingName: lease.room.building.name,
          floor: lease.room.floor,
          roomNumber: lease.room.roomNumber,
          leaseId: lease.id,
          leaseNumber: lease.leaseNumber,
          tenantId: lease.tenantId,
          tenantName: lease.tenant.fullName,
          methodOrStatus: charge.status,
          description: charge.notes || `Rent & utilities charge (${charge.periodMonth})`,
          debitCents: charge.amountCents,
          creditCents: 0,
        });

        for (const item of charge.lineItems) {
          if (utilityFilterLower && item.label.trim().toLowerCase() !== utilityFilterLower) {
            continue;
          }
          const inferredBillingMode =
            item.leaseUtilityConfig?.billingMode ??
            (item.quantity !== null && item.unitRateCents !== null
              ? 'PER_SQM'
              : item.previousReading !== null || item.currentReading !== null
                ? 'PER_SQM'
                : null);
          const unitLabel =
            item.leaseUtilityConfig?.unitLabel ?? (inferredBillingMode === 'PER_SQM' ? 'm²' : null);

          utilityUsage.push({
            lineItemId: item.id,
            periodMonth: charge.periodMonth,
            buildingId: lease.room.buildingId,
            buildingCode: lease.room.building.code,
            buildingName: lease.room.building.name,
            floor: lease.room.floor,
            roomId: lease.roomId,
            roomNumber: lease.room.roomNumber,
            tenantId: lease.tenantId,
            tenantName: lease.tenant.fullName,
            leaseId: lease.id,
            leaseNumber: lease.leaseNumber,
            utilityName: item.label,
            lineType: item.lineType,
            billingMode: inferredBillingMode,
            unitLabel,
            previousReading: item.previousReading,
            currentReading: item.currentReading,
            quantity: item.quantity,
            unitRateCents: item.unitRateCents,
            amountCents: item.amountCents,
          });

          const subtotalKey = `${item.label.trim().toLowerCase()}::${item.lineType}::${inferredBillingMode ?? ''}::${unitLabel ?? ''}`;
          const prevSub = utilityAgg.get(subtotalKey) ?? {
            utilityName: item.label,
            lineType: item.lineType,
            billingMode: inferredBillingMode,
            unitLabel,
            entryCount: 0,
            totalQuantity: 0,
            totalAmountCents: 0,
          };
          prevSub.entryCount += 1;
          prevSub.totalQuantity += item.quantity ?? 0;
          prevSub.totalAmountCents += item.amountCents;
          utilityAgg.set(subtotalKey, prevSub);
        }
      }
    }

    for (const payment of rangePayments) {
      const isCredit = payment.amountCents >= 0;
      rawStatementEvents.push({
        entryId: `pay:${payment.id}`,
        entryDate: payment.paidAt.toISOString(),
        periodOrRef: payment.entryNumber,
        entryCategory: payment.entryType,
        buildingCode: payment.lease.room.building.code,
        buildingName: payment.lease.room.building.name,
        floor: payment.lease.room.floor,
        roomNumber: payment.lease.room.roomNumber,
        leaseId: payment.leaseId,
        leaseNumber: payment.lease.leaseNumber,
        tenantId: payment.lease.tenantId,
        tenantName: payment.lease.tenant.fullName,
        methodOrStatus: payment.paymentMethod,
        description: payment.reason || payment.referenceNumber || payment.entryType,
        debitCents: isCredit ? 0 : Math.abs(payment.amountCents),
        creditCents: isCredit ? payment.amountCents : 0,
      });
    }

    rawStatementEvents.sort((a, b) => {
      const dateCmp = a.entryDate.localeCompare(b.entryDate);
      if (dateCmp !== 0) return dateCmp;
      if (a.entryCategory === 'CHARGE' && b.entryCategory !== 'CHARGE') return -1;
      if (a.entryCategory !== 'CHARGE' && b.entryCategory === 'CHARGE') return 1;
      return a.entryId.localeCompare(b.entryId);
    });

    const runningByLease = new Map<string, number>(openingBalanceByLease);
    const accountStatement: AccountStatementRow[] = rawStatementEvents.map((event) => {
      const nextBalance =
        (runningByLease.get(event.leaseId) ?? 0) + event.debitCents - event.creditCents;
      runningByLease.set(event.leaseId, nextBalance);
      return {
        ...event,
        runningBalanceCents: nextBalance,
      };
    });

    utilityUsage.sort((a, b) => {
      const periodCmp = b.periodMonth.localeCompare(a.periodMonth);
      if (periodCmp !== 0) return periodCmp;
      const bldCmp = a.buildingCode.localeCompare(b.buildingCode);
      if (bldCmp !== 0) return bldCmp;
      const roomCmp = a.roomNumber.localeCompare(b.roomNumber);
      if (roomCmp !== 0) return roomCmp;
      return a.utilityName.localeCompare(b.utilityName);
    });

    const utilitySubtotals = Array.from(utilityAgg.values())
      .map((row) => ({
        ...row,
        totalQuantity: Math.round(row.totalQuantity * 100) / 100,
      }))
      .sort((a, b) => b.totalAmountCents - a.totalAmountCents);

    invoiceTaxDetails.sort((a, b) => {
      const periodCmp = b.periodMonth.localeCompare(a.periodMonth);
      if (periodCmp !== 0) return periodCmp;
      const bldCmp = a.buildingCode.localeCompare(b.buildingCode);
      if (bldCmp !== 0) return bldCmp;
      return a.roomNumber.localeCompare(b.roomNumber);
    });

    overdueBalances.sort((a, b) => b.overdueAmountCents - a.overdueAmountCents);
    leaseRenewals.sort((a, b) => b.renewedAt.localeCompare(a.renewedAt));

    const expenseByCategory = new Map<string, { count: number; totalCents: number }>();
    const expenseEntries: ExpenseLedgerRow[] = expenses.map((exp) => {
      const prev = expenseByCategory.get(exp.category) ?? { count: 0, totalCents: 0 };
      prev.count += 1;
      prev.totalCents += exp.amountCents;
      expenseByCategory.set(exp.category, prev);

      return {
        id: exp.id,
        expenseNumber: exp.expenseNumber,
        expenseDate: exp.expenseDate.toISOString(),
        buildingId: exp.buildingId,
        buildingName: exp.building?.name ?? 'General',
        category: exp.category,
        title: exp.title,
        vendor: exp.vendor,
        receiptRef: exp.receiptRef,
        notes: exp.notes,
        amountCents: exp.amountCents,
      };
    });

    const expenseSummary: ExpenseStatementRow[] = Array.from(expenseByCategory.entries())
      .map(([category, agg]) => ({
        category,
        expenseCount: agg.count,
        totalAmountCents: agg.totalCents,
      }))
      .sort((a, b) => b.totalAmountCents - a.totalAmountCents);

    const totalBaseRentCents = invoiceTaxDetails.reduce((s, r) => s + r.baseRentCents, 0);
    const totalVatCents = invoiceTaxDetails.reduce((s, r) => s + r.vatCents, 0);
    const totalWithholdingCents = invoiceTaxDetails.reduce((s, r) => s + r.withholdingCents, 0);
    const totalBilledCents = invoiceTaxDetails.reduce((s, r) => s + r.amountCents, 0);
    const totalCollectedCents = invoiceTaxDetails.reduce((s, r) => s + r.paidCents, 0);
    const totalOutstandingCents = invoiceTaxDetails.reduce((s, r) => s + r.outstandingCents, 0);
    const totalUtilitiesCents = invoiceTaxDetails.reduce((s, r) => s + r.utilitiesTotalCents, 0);
    const totalExpensesCents = expenseEntries.reduce((s, e) => s + e.amountCents, 0);

    const summary: ReportsSummaryMetrics = {
      totalBaseRentCents,
      totalVatCents,
      totalWithholdingCents,
      totalUtilitiesCents,
      totalBilledCents,
      totalCollectedCents,
      totalOutstandingCents,
      totalExpensesCents,
      netOperatingCents: totalCollectedCents - totalExpensesCents,
      collectionRatePercent: formatRatioPercent(totalCollectedCents, totalBilledCents),
      utilityEntryCount: utilityUsage.length,
      invoiceCount: invoiceTaxDetails.length,
      expenseEntryCount: expenseEntries.length,
      overdueLeaseCount: overdueBalances.length,
    };

    const monthlyTrend = buildMonthlyTrend(fromMonth, toMonth, invoiceTaxDetails, expenseEntries);

    const appliedFilters: ReportAppliedFilters = {
      fromMonth,
      toMonth,
      ...(filter.allTime ? { allTime: true } : {}),
      ...(filter.buildingId ? { buildingId: filter.buildingId } : {}),
      ...(filter.floor !== undefined ? { floor: filter.floor } : {}),
      ...(filter.roomId ? { roomId: filter.roomId } : {}),
      ...(filter.tenantId ? { tenantId: filter.tenantId } : {}),
      ...(filter.leaseId ? { leaseId: filter.leaseId } : {}),
      ...(filter.utilityName ? { utilityName: filter.utilityName } : {}),
      ...(filter.leaseStatus ? { leaseStatus: filter.leaseStatus } : {}),
    };

    return {
      generatedAt: now.toISOString(),
      month: fromMonth === toMonth ? fromMonth : toMonth,
      fromMonth,
      toMonth,
      appliedFilters,
      summary,
      monthlyTrend,
      filterOptions,
      collectionSummary,
      utilityUsage,
      utilitySubtotals,
      invoiceTaxDetails,
      occupancy,
      unitPerformance,
      accountStatement,
      overdueBalances,
      expenseSummary,
      expenseEntries,
      tenantRoster,
      leaseRenewals,
    };
  }

  async getLeaseNoticeData(leaseId: string, generatedBy: string): Promise<LeaseNoticeData> {
    const lease = await this.prisma.lease.findFirst({
      where: { id: leaseId, deletedAt: null },
      include: {
        room: { include: { building: true } },
        tenant: true,
        utilities: {
          where: { isEnabled: true },
          orderBy: { name: 'asc' },
        },
        renewals: {
          include: { performedBy: { select: { fullName: true, username: true } } },
          orderBy: { renewedAt: 'asc' },
        },
        charges: {
          where: { status: { not: 'VOID' } },
          include: { payments: { select: { amountCents: true } } },
          orderBy: { dueDate: 'asc' },
        },
        payments: {
          where: {
            NOT: [
              { entryType: 'DEPOSIT' as const },
              {
                entryType: 'REVERSAL' as const,
                relatedEntry: { is: { entryType: 'DEPOSIT' as const } },
              },
            ],
          },
          select: { amountCents: true },
        },
      },
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }

    const now = new Date();
    const endOfToday = getEndOfUtcDay(now);
    const totalChargedCents = lease.charges
      .filter((c) => c.dueDate <= endOfToday || c.status === 'PAID')
      .reduce((s, c) => s + c.amountCents, 0);
    const totalPaidCents = lease.payments.reduce((s, p) => s + p.amountCents, 0);

    const overdueCharges = lease.charges
      .map((c) => {
        const paidCents = c.payments.reduce((s, p) => s + p.amountCents, 0);
        return {
          periodMonth: c.periodMonth,
          dueDate: c.dueDate.toISOString().slice(0, 10),
          amountCents: c.amountCents,
          paidCents,
          outstandingCents: Math.max(0, c.amountCents - paidCents),
          rawDue: c.dueDate,
        };
      })
      .filter((c) => c.outstandingCents > 0 && c.rawDue <= now)
      .map(({ rawDue: _ignored, ...rest }) => rest);

    return {
      leaseId: lease.id,
      leaseNumber: lease.leaseNumber,
      generatedAt: now.toISOString(),
      generatedBy,
      buildingName: lease.room.building.name,
      buildingAddress: lease.room.building.address,
      roomNumber: lease.room.roomNumber,
      roomType: lease.room.roomType,
      floor: lease.room.floor,
      sizeSqm: lease.room.sizeSqm,
      tenantName: lease.tenant.fullName,
      tenantAmharicName: lease.tenant.amharicName,
      tenantBrandName: lease.tenant.brandName,
      tenantTinNumber: lease.tenant.tinNumber,
      tenantContactPerson: lease.tenant.contactPerson,
      tenantPhone: lease.tenant.phone,
      tenantSecondaryPhone: lease.tenant.secondaryPhone,
      tenantEmail: lease.tenant.email,
      tenantIdNumber: lease.tenant.idNumber,
      startDate: lease.startDate.toISOString().slice(0, 10),
      endDate: lease.endDate.toISOString().slice(0, 10),
      initialEndDate: (lease.renewals[0]?.previousEndDate ?? lease.endDate)
        .toISOString()
        .slice(0, 10),
      monthlyRentCents: lease.monthlyRentCents,
      initialMonthlyRentCents:
        lease.renewals[0]?.previousMonthlyRentCents ?? lease.monthlyRentCents,
      depositCents: lease.depositCents,
      billingDay: lease.billingDay,
      paymentFrequencyMonths: lease.paymentFrequencyMonths,
      vatEnabled: lease.vatEnabled,
      withholdingRateBps: lease.withholdingRateBps,
      utilities: lease.utilities.map((u) => ({
        name: u.name,
        lineType: u.lineType,
        billingMode: u.billingMode,
        fixedAmountCents: u.fixedAmountCents,
        unitLabel: u.unitLabel,
        unitRateCents: u.unitRateCents,
      })),
      renewals: lease.renewals.map((r) => ({
        id: r.id,
        leaseId: r.leaseId,
        previousEndDate: r.previousEndDate.toISOString(),
        newEndDate: r.newEndDate.toISOString(),
        previousMonthlyRentCents: r.previousMonthlyRentCents,
        newMonthlyRentCents: r.newMonthlyRentCents,
        previousPaymentFrequencyMonths: r.previousPaymentFrequencyMonths,
        newPaymentFrequencyMonths: r.newPaymentFrequencyMonths,
        rentChangeCents: r.newMonthlyRentCents - r.previousMonthlyRentCents,
        notes: r.notes,
        performedByUserId: r.performedByUserId,
        performedByName: r.performedBy?.fullName ?? r.performedBy?.username ?? null,
        renewedAt: r.renewedAt.toISOString(),
      })),
      totalChargedCents,
      totalPaidCents,
      balanceCents: totalChargedCents - totalPaidCents,
      overdueCharges,
    };
  }
}
