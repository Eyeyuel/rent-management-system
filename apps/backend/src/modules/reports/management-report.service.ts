import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  BankDepositSummaryRow,
  ExpectedBuildingGroup,
  ExpectedVsCollectedRow,
  ManagementReportsOverview,
  RentCollectedBuildingGroup,
  RentCollectedRow,
  UncollectedAccrualRow,
  UncollectedBuildingGroup,
} from '@rent/shared-types';
import type { ManagementReportFilterInput } from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { getEndOfUtcDay } from '../leases/lease-charges.helper.js';

function sanitizeIsoDay(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException(`Invalid date format: ${value}`);
  }
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid date value: ${value}`);
  }
  return trimmed;
}

function getMonthBoundsUtc(monthStr: string): { start: Date; end: Date } {
  const [yearRaw, monthRaw] = monthStr.split('-');
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  return { start, end };
}

@Injectable()
export class ManagementReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getManagementReports(
    filter: ManagementReportFilterInput,
  ): Promise<ManagementReportsOverview> {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const currentMonth = todayIso.slice(0, 7);

    const asOfDate = sanitizeIsoDay(filter.asOfDate) ?? todayIso;
    const rawFrom = sanitizeIsoDay(filter.fromDate) ?? `${currentMonth}-01`;
    const rawTo = sanitizeIsoDay(filter.toDate) ?? todayIso;
    const [collectedFromDate, collectedToDate] =
      rawFrom <= rawTo ? [rawFrom, rawTo] : [rawTo, rawFrom];
    const expectedMonth =
      filter.expectedMonth && /^\d{4}-\d{2}$/.test(filter.expectedMonth)
        ? filter.expectedMonth
        : currentMonth;
    const selectedBuildingId = filter.buildingId?.trim() || null;
    const selectedBank = filter.bankName?.trim() || null;
    const uncollectedStatus = filter.uncollectedStatus ?? 'all';
    const expectedStatus = filter.expectedStatus ?? 'all';

    const availableBuildings = await this.prisma.building.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });

    const buildingOrder = new Map<string, number>();
    availableBuildings.forEach((b, idx) => buildingOrder.set(b.id, idx));

    const asOfEnd = getEndOfUtcDay(new Date(`${asOfDate}T00:00:00.000Z`));
    const collectedStart = new Date(`${collectedFromDate}T00:00:00.000Z`);
    const collectedEnd = getEndOfUtcDay(new Date(`${collectedToDate}T00:00:00.000Z`));
    const { start: expectedStart, end: expectedEnd } = getMonthBoundsUtc(expectedMonth);

    const [leasesWithDueCharges, paymentRows, expectedCharges] = await Promise.all([
      this.prisma.lease.findMany({
        where: {
          deletedAt: null,
          ...(selectedBuildingId ? { room: { buildingId: selectedBuildingId } } : {}),
        },
        include: {
          room: {
            include: {
              building: { select: { id: true, code: true, name: true } },
            },
          },
          tenant: { select: { fullName: true, brandName: true } },
          charges: {
            where: {
              status: { not: 'VOID' },
              dueDate: { lte: asOfEnd },
            },
            include: {
              payments: {
                where: { paidAt: { lte: asOfEnd } },
                select: { amountCents: true },
              },
            },
            orderBy: { dueDate: 'asc' },
          },
        },
        orderBy: [{ room: { roomNumber: 'asc' } }],
      }),

      this.prisma.paymentEntry.findMany({
        where: {
          entryType: { in: ['PAYMENT', 'DEPOSIT'] },
          paidAt: { gte: collectedStart, lte: collectedEnd },
          reversals: { none: {} },
          lease: {
            deletedAt: null,
            ...(selectedBuildingId ? { room: { buildingId: selectedBuildingId } } : {}),
          },
          ...(selectedBank ? { bankName: selectedBank } : {}),
        },
        include: {
          lease: {
            include: {
              tenant: { select: { fullName: true, brandName: true } },
              room: {
                include: {
                  building: { select: { id: true, code: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: [{ paidAt: 'asc' }, { createdAt: 'asc' }],
      }),

      this.prisma.rentCharge.findMany({
        where: {
          status: { not: 'VOID' },
          dueDate: { gte: expectedStart, lte: expectedEnd },
          lease: {
            deletedAt: null,
            ...(selectedBuildingId ? { room: { buildingId: selectedBuildingId } } : {}),
          },
        },
        include: {
          lease: {
            include: {
              tenant: { select: { fullName: true, brandName: true } },
              room: {
                include: {
                  building: { select: { id: true, code: true, name: true } },
                },
              },
              charges: {
                where: { status: 'PAID' },
                select: {
                  id: true,
                  dueDate: true,
                  periodStartDate: true,
                  periodEndDate: true,
                },
                orderBy: { dueDate: 'desc' },
              },
            },
          },
          payments: {
            select: {
              amountCents: true,
              entryNumber: true,
              referenceNumber: true,
              entryType: true,
              reversals: { select: { id: true } },
            },
            orderBy: { paidAt: 'desc' },
          },
        },
        orderBy: [{ dueDate: 'asc' }, { lease: { room: { roomNumber: 'asc' } } }],
      }),
    ]);

    // 1. Uncollected / Accrual grouped by building
    const uncollectedMap = new Map<string, UncollectedBuildingGroup>();
    const uncollectedStatusCounts = { all: 0, unpaid: 0, litigation: 0 };
    for (const lease of leasesWithDueCharges) {
      const unpaidCharges = lease.charges
        .map((ch) => {
          const paidCents = ch.payments.reduce((sum, p) => sum + p.amountCents, 0);
          const outstandingCents = Math.max(0, ch.amountCents - paidCents);
          return { ...ch, outstandingCents };
        })
        .filter((ch) => ch.outstandingCents > 0);

      if (unpaidCharges.length === 0) continue;
      uncollectedStatusCounts.all += 1;
      if (lease.isUnderLitigation) {
        uncollectedStatusCounts.litigation += 1;
      } else {
        uncollectedStatusCounts.unpaid += 1;
      }

      if (uncollectedStatus === 'unpaid' && lease.isUnderLitigation) continue;
      if (uncollectedStatus === 'litigation' && !lease.isUnderLitigation) continue;

      const totalOutstandingCents = unpaidCharges.reduce((sum, c) => sum + c.outstandingCents, 0);
      const overdueMonths = unpaidCharges.reduce((sum, c) => sum + c.cycleMonths, 0);
      const earliestDueDate = unpaidCharges[0]!.dueDate;
      const daysOverdue = Math.max(
        0,
        Math.floor((asOfEnd.getTime() - earliestDueDate.getTime()) / 86_400_000),
      );
      const monthlyRentBeforeVatCents = lease.monthlyRentCents;
      const monthlyRentWithVatCents = lease.vatEnabled
        ? Math.round(lease.monthlyRentCents * 1.15)
        : lease.monthlyRentCents;
      const areaSqm = lease.room.sizeSqm ?? null;
      const unitPricePerSqmWithVatCents =
        areaSqm !== null && areaSqm > 0 ? Math.round(monthlyRentWithVatCents / areaSqm) : null;
      const unpaidCents = lease.isUnderLitigation ? 0 : totalOutstandingCents;
      const underLitigationCents = lease.isUnderLitigation ? totalOutstandingCents : 0;

      const bld = lease.room.building;
      const row: UncollectedAccrualRow = {
        leaseId: lease.id,
        leaseNumber: lease.leaseNumber,
        buildingId: bld.id,
        buildingName: bld.name,
        roomNumber: lease.room.roomNumber,
        tenantName: lease.tenant.fullName,
        tenantBrandName: lease.tenant.brandName ?? null,
        areaSqm,
        unitPricePerSqmWithVatCents,
        overdueMonths,
        monthlyRentBeforeVatCents,
        monthlyRentWithVatCents,
        daysOverdue,
        isUnderLitigation: lease.isUnderLitigation,
        litigationSince: lease.litigationSince ? lease.litigationSince.toISOString() : null,
        litigationNotes: lease.litigationNotes ?? null,
        unpaidCents,
        underLitigationCents,
        totalCents: totalOutstandingCents,
      };

      let group = uncollectedMap.get(bld.id);
      if (!group) {
        group = {
          buildingId: bld.id,
          buildingName: bld.name,
          buildingCode: bld.code,
          rows: [],
          unpaidCents: 0,
          underLitigationCents: 0,
          totalCents: 0,
          tenantCount: 0,
          litigationCount: 0,
        };
        uncollectedMap.set(bld.id, group);
      }
      group.rows.push(row);
      group.unpaidCents += unpaidCents;
      group.underLitigationCents += underLitigationCents;
      group.totalCents += totalOutstandingCents;
      group.tenantCount += 1;
      if (lease.isUnderLitigation) {
        group.litigationCount += 1;
      }
    }

    const uncollectedBuildings = Array.from(uncollectedMap.values())
      .sort(
        (a, b) =>
          (buildingOrder.get(a.buildingId) ?? 999) - (buildingOrder.get(b.buildingId) ?? 999),
      )
      .map((g) => ({
        ...g,
        rows: [...g.rows].sort((a, b) => {
          if (a.isUnderLitigation !== b.isUnderLitigation) {
            return a.isUnderLitigation ? 1 : -1;
          }
          if (b.daysOverdue !== a.daysOverdue) {
            return b.daysOverdue - a.daysOverdue;
          }
          return a.roomNumber.localeCompare(b.roomNumber);
        }),
      }));

    // 2. Rent Collected + Guarantee/Deposit grouped by building & bank
    const collectedMap = new Map<string, RentCollectedBuildingGroup>();
    const bankMap = new Map<string, BankDepositSummaryRow>();

    for (const entry of paymentRows) {
      const bld = entry.lease.room.building;
      const rentCollectedCents = entry.entryType === 'PAYMENT' ? entry.amountCents : 0;
      const guaranteeCents = entry.entryType === 'DEPOSIT' ? entry.amountCents : 0;
      const totalCents = rentCollectedCents + guaranteeCents;
      const bankOrMethodLabel = entry.bankName?.trim() || entry.paymentMethod;

      const row: RentCollectedRow = {
        paymentId: entry.id,
        entryNumber: entry.entryNumber,
        leaseId: entry.leaseId,
        leaseNumber: entry.lease.leaseNumber,
        buildingId: bld.id,
        buildingName: bld.name,
        roomNumber: entry.lease.room.roomNumber,
        tenantName: entry.lease.tenant.fullName,
        tenantBrandName: entry.lease.tenant.brandName ?? null,
        rentCollectedCents,
        guaranteeCents,
        totalCents,
        paidAt: entry.paidAt.toISOString(),
        depositDate: entry.depositDate ? entry.depositDate.toISOString() : null,
        paymentMethod: entry.paymentMethod,
        bankName: entry.bankName ?? null,
        bankOrMethodLabel,
        referenceNumber: entry.referenceNumber ?? entry.chequeNumber ?? null,
      };

      let group = collectedMap.get(bld.id);
      if (!group) {
        group = {
          buildingId: bld.id,
          buildingName: bld.name,
          buildingCode: bld.code,
          rows: [],
          rentCollectedCents: 0,
          guaranteeCents: 0,
          totalCents: 0,
          entryCount: 0,
        };
        collectedMap.set(bld.id, group);
      }
      group.rows.push(row);
      group.rentCollectedCents += rentCollectedCents;
      group.guaranteeCents += guaranteeCents;
      group.totalCents += totalCents;
      group.entryCount += 1;

      let bankBucket = bankMap.get(bankOrMethodLabel);
      if (!bankBucket) {
        bankBucket = {
          bankName: bankOrMethodLabel,
          paymentCount: 0,
          rentCollectedCents: 0,
          guaranteeCents: 0,
          totalCents: 0,
        };
        bankMap.set(bankOrMethodLabel, bankBucket);
      }
      bankBucket.paymentCount += 1;
      bankBucket.rentCollectedCents += rentCollectedCents;
      bankBucket.guaranteeCents += guaranteeCents;
      bankBucket.totalCents += totalCents;
    }

    const collectedBuildings = Array.from(collectedMap.values()).sort(
      (a, b) => (buildingOrder.get(a.buildingId) ?? 999) - (buildingOrder.get(b.buildingId) ?? 999),
    );
    const bankBreakdown = Array.from(bankMap.values()).sort((a, b) => b.totalCents - a.totalCents);

    // 3. Expected vs Collected for expectedMonth
    const expectedMap = new Map<string, ExpectedBuildingGroup>();
    const expectedStatusCounts = { all: 0, pending: 0, collected: 0 };
    for (const charge of expectedCharges) {
      const bld = charge.lease.room.building;
      const netPaidCents = Math.max(
        0,
        charge.payments.reduce((sum, p) => sum + p.amountCents, 0),
      );
      const expectedTotalCents = charge.amountCents;
      const collectedCents = Math.min(expectedTotalCents, netPaidCents);
      const remainingUncollectedCents = Math.max(0, expectedTotalCents - collectedCents);

      expectedStatusCounts.all += 1;
      if (remainingUncollectedCents > 0) {
        expectedStatusCounts.pending += 1;
      } else if (collectedCents > 0) {
        expectedStatusCounts.collected += 1;
      }

      if (expectedStatus === 'pending' && remainingUncollectedCents <= 0) continue;
      if (
        expectedStatus === 'collected' &&
        !(remainingUncollectedCents === 0 && collectedCents > 0)
      ) {
        continue;
      }

      const activePayment = charge.payments.find(
        (p) => p.entryType === 'PAYMENT' && p.reversals.length === 0,
      );
      const priorPaid = charge.lease.charges.find(
        (c) =>
          c.id !== charge.id &&
          c.dueDate < charge.dueDate &&
          c.periodStartDate !== null &&
          c.periodEndDate !== null,
      );
      const fallbackSelfPaid =
        charge.status === 'PAID' && charge.periodStartDate && charge.periodEndDate ? charge : null;
      const lastPaid = priorPaid ?? fallbackSelfPaid;

      const row: ExpectedVsCollectedRow = {
        chargeId: charge.id,
        leaseId: charge.leaseId,
        leaseNumber: charge.lease.leaseNumber,
        buildingId: bld.id,
        buildingName: bld.name,
        roomNumber: charge.lease.room.roomNumber,
        tenantName: charge.lease.tenant.fullName,
        tenantBrandName: charge.lease.tenant.brandName ?? null,
        areaSqm: charge.lease.room.sizeSqm ?? null,
        contractStartDate: charge.lease.startDate.toISOString(),
        contractEndDate: charge.lease.endDate.toISOString(),
        lastPaymentStartDate: lastPaid?.periodStartDate?.toISOString() ?? null,
        lastPaymentEndDate: lastPaid?.periodEndDate?.toISOString() ?? null,
        cycleMonths: charge.cycleMonths,
        monthlyRentBeforeVatCents: charge.lease.monthlyRentCents,
        expectedTotalCents,
        collectedCents,
        remainingUncollectedCents,
        dueDate: charge.dueDate.toISOString(),
        status: charge.status,
        referenceNumber: activePayment
          ? (activePayment.referenceNumber ?? activePayment.entryNumber)
          : null,
      };

      let group = expectedMap.get(bld.id);
      if (!group) {
        group = {
          buildingId: bld.id,
          buildingName: bld.name,
          buildingCode: bld.code,
          rows: [],
          expectedTotalCents: 0,
          collectedCents: 0,
          remainingUncollectedCents: 0,
          collectionRatePercent: null,
          tenantCount: 0,
          collectedCount: 0,
        };
        expectedMap.set(bld.id, group);
      }
      group.rows.push(row);
      group.expectedTotalCents += expectedTotalCents;
      group.collectedCents += collectedCents;
      group.remainingUncollectedCents += remainingUncollectedCents;
      group.tenantCount += 1;
      if (remainingUncollectedCents === 0 && collectedCents > 0) {
        group.collectedCount += 1;
      }
    }

    const expectedBuildings = Array.from(expectedMap.values())
      .sort(
        (a, b) =>
          (buildingOrder.get(a.buildingId) ?? 999) - (buildingOrder.get(b.buildingId) ?? 999),
      )
      .map((g) => ({
        ...g,
        collectionRatePercent:
          g.expectedTotalCents > 0
            ? Math.round((g.collectedCents / g.expectedTotalCents) * 1000) / 10
            : null,
      }));

    const totalUnpaidCents = uncollectedBuildings.reduce((sum, g) => sum + g.unpaidCents, 0);
    const totalUnderLitigationCents = uncollectedBuildings.reduce(
      (sum, g) => sum + g.underLitigationCents,
      0,
    );
    const grandTotalUncollected = totalUnpaidCents + totalUnderLitigationCents;
    const overdueTenantCount = uncollectedBuildings.reduce((sum, g) => sum + g.tenantCount, 0);
    const litigationCount = uncollectedBuildings.reduce((sum, g) => sum + g.litigationCount, 0);

    const totalRentCollectedCents = collectedBuildings.reduce(
      (sum, g) => sum + g.rentCollectedCents,
      0,
    );
    const totalGuaranteeCents = collectedBuildings.reduce((sum, g) => sum + g.guaranteeCents, 0);
    const grandTotalCollected = totalRentCollectedCents + totalGuaranteeCents;
    const entryCount = collectedBuildings.reduce((sum, g) => sum + g.entryCount, 0);

    const totalExpectedCents = expectedBuildings.reduce((sum, g) => sum + g.expectedTotalCents, 0);
    const totalExpectedCollectedCents = expectedBuildings.reduce(
      (sum, g) => sum + g.collectedCents,
      0,
    );
    const totalRemainingCents = expectedBuildings.reduce(
      (sum, g) => sum + g.remainingUncollectedCents,
      0,
    );
    const totalExpectedCount = expectedBuildings.reduce((sum, g) => sum + g.tenantCount, 0);
    const totalCollectedCount = expectedBuildings.reduce((sum, g) => sum + g.collectedCount, 0);

    return {
      generatedAt: now.toISOString(),
      asOfDate,
      collectedFromDate,
      collectedToDate,
      expectedMonth,
      selectedBuildingId,
      availableBuildings,
      uncollected: {
        buildings: uncollectedBuildings,
        totalUnpaidCents,
        totalUnderLitigationCents,
        grandTotalCents: grandTotalUncollected,
        overdueTenantCount,
        litigationCount,
        statusCounts: uncollectedStatusCounts,
      },
      collected: {
        buildings: collectedBuildings,
        bankBreakdown,
        totalRentCollectedCents,
        totalGuaranteeCents,
        grandTotalCents: grandTotalCollected,
        entryCount,
      },
      expected: {
        buildings: expectedBuildings,
        totalExpectedCents,
        totalCollectedCents: totalExpectedCollectedCents,
        totalRemainingCents,
        collectionRatePercent:
          totalExpectedCents > 0
            ? Math.round((totalExpectedCollectedCents / totalExpectedCents) * 1000) / 10
            : null,
        totalCount: totalExpectedCount,
        collectedCount: totalCollectedCount,
        statusCounts: expectedStatusCounts,
      },
    };
  }
}
