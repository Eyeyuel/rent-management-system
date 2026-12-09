import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  AccrualSortKey,
  DetailedAccrualBuildingGroup,
  DetailedAccrualReport,
  DetailedAccrualRow,
} from '@rent/shared-types';
import type { DetailedAccrualFilterInput } from '@rent/shared-validation';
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

function compareRows(a: DetailedAccrualRow, b: DetailedAccrualRow, sortBy: AccrualSortKey): number {
  switch (sortBy) {
    case 'accrualDesc':
      if (b.accrualCents !== a.accrualCents) return b.accrualCents - a.accrualCents;
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      return a.roomNumber.localeCompare(b.roomNumber);
    case 'nextTotalDesc':
      if (b.nextInvoicesTotalCents !== a.nextInvoicesTotalCents) {
        return b.nextInvoicesTotalCents - a.nextInvoicesTotalCents;
      }
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      return a.roomNumber.localeCompare(b.roomNumber);
    case 'roomAsc': {
      const cmp = a.roomNumber.localeCompare(b.roomNumber);
      return cmp !== 0 ? cmp : b.daysOverdue - a.daysOverdue;
    }
    case 'tenantAsc': {
      const cmp = a.tenantName.localeCompare(b.tenantName);
      return cmp !== 0 ? cmp : a.roomNumber.localeCompare(b.roomNumber);
    }
    case 'daysOverdueDesc':
    default:
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      if (b.accrualCents !== a.accrualCents) return b.accrualCents - a.accrualCents;
      return a.roomNumber.localeCompare(b.roomNumber);
  }
}

@Injectable()
export class DetailedAccrualService {
  constructor(private readonly prisma: PrismaService) {}

  async getDetailedAccrualReport(
    filter: DetailedAccrualFilterInput,
  ): Promise<DetailedAccrualReport> {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);

    const asOfDate = sanitizeIsoDay(filter.asOfDate) ?? todayIso;
    const selectedBuildingId = filter.buildingId?.trim() || null;
    const selectedFloor = filter.floor ?? null;
    const litigationScope = filter.litigationScope ?? 'all';
    const minDaysOverdue = filter.minDaysOverdue ?? 0;
    const includeServiceChargeInAccrual = Boolean(filter.includeServiceChargeInAccrual);
    const capAccrualAtUnpaidTotal = filter.capAccrualAtUnpaidTotal ?? true;
    const calendarMode = filter.calendarMode ?? 'ec';
    const sortBy = filter.sortBy ?? 'daysOverdueDesc';

    const asOfEnd = getEndOfUtcDay(new Date(`${asOfDate}T00:00:00.000Z`));

    const [availableBuildings, floorRows, leases] = await Promise.all([
      this.prisma.building.findMany({
        where: { deletedAt: null },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.room.findMany({
        where: {
          deletedAt: null,
          ...(selectedBuildingId ? { buildingId: selectedBuildingId } : {}),
        },
        select: { floor: true },
        distinct: ['floor'],
        orderBy: { floor: 'asc' },
      }),
      this.prisma.lease.findMany({
        where: {
          deletedAt: null,
          ...(selectedBuildingId || selectedFloor !== null
            ? {
                room: {
                  ...(selectedBuildingId ? { buildingId: selectedBuildingId } : {}),
                  ...(selectedFloor !== null ? { floor: selectedFloor } : {}),
                },
              }
            : {}),
          ...(litigationScope === 'only'
            ? { isUnderLitigation: true }
            : litigationScope === 'exclude'
              ? { isUnderLitigation: false }
              : {}),
        },
        include: {
          room: {
            include: {
              building: { select: { id: true, code: true, name: true } },
            },
          },
          tenant: { select: { fullName: true, brandName: true } },
          utilities: {
            where: { isEnabled: true },
            select: { billingMode: true, fixedAmountCents: true, unitRateCents: true },
          },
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
      }),
    ]);

    const buildingOrder = new Map<string, number>();
    availableBuildings.forEach((b, idx) => buildingOrder.set(b.id, idx));

    const availableFloors = floorRows.map((r) => r.floor).sort((a, b) => a - b);

    const groupMap = new Map<string, DetailedAccrualBuildingGroup>();

    for (const lease of leases) {
      const evaluatedCharges = lease.charges.map((ch) => {
        const paidCents = ch.payments.reduce((sum, p) => sum + p.amountCents, 0);
        const outstandingCents = Math.max(0, ch.amountCents - paidCents);
        return { ...ch, outstandingCents };
      });
      const unpaidCharges = evaluatedCharges.filter((ch) => ch.outstandingCents > 0);

      if (unpaidCharges.length === 0) continue;

      const earliestDueDate = unpaidCharges[0]!.dueDate;
      const daysOverdue = Math.max(
        0,
        Math.floor((asOfEnd.getTime() - earliestDueDate.getTime()) / 86_400_000),
      );
      if (daysOverdue < minDaysOverdue) continue;

      const monthlyRentBeforeVatCents = lease.monthlyRentCents;
      const pricePerMonthCents = lease.vatEnabled
        ? Math.round(lease.monthlyRentCents * 1.15)
        : lease.monthlyRentCents;
      const areaSqm = lease.room.sizeSqm ?? null;
      const sqmPriceCents =
        areaSqm !== null && areaSqm > 0 ? Math.round(pricePerMonthCents / areaSqm) : null;

      const serviceChargeMonthlyCents = lease.utilities.reduce((sum, u) => {
        if (u.billingMode === 'PER_SQM') {
          return sum + Math.round(u.unitRateCents * (areaSqm ?? 0));
        }
        return sum + u.fixedAmountCents;
      }, 0);

      const nextInvoiceMonths = unpaidCharges.reduce((sum, ch) => sum + ch.cycleMonths, 0);
      const firstCharge = unpaidCharges[0]!;
      const lastCharge = unpaidCharges[unpaidCharges.length - 1]!;
      const paymentDurationStart = (
        firstCharge.periodStartDate ?? firstCharge.dueDate
      ).toISOString();
      const paymentDurationEnd = (lastCharge.periodEndDate ?? lastCharge.dueDate).toISOString();
      const nextInvoicesTotalCents = unpaidCharges.reduce(
        (sum, ch) => sum + ch.outstandingCents,
        0,
      );

      const hasPaidGap = evaluatedCharges.some(
        (ch) =>
          ch.outstandingCents === 0 &&
          ch.dueDate > earliestDueDate &&
          ch.dueDate < lastCharge.dueDate,
      );
      const accrualDays = hasPaidGap
        ? unpaidCharges.reduce((sum, ch) => {
            const chStart = ch.periodStartDate ?? ch.dueDate;
            const chEnd =
              ch.periodEndDate && ch.periodEndDate < asOfEnd ? ch.periodEndDate : asOfEnd;
            return (
              sum + Math.max(0, Math.floor((chEnd.getTime() - chStart.getTime()) / 86_400_000))
            );
          }, 0)
        : daysOverdue;

      const monthlyAccrualBaseCents = includeServiceChargeInAccrual
        ? pricePerMonthCents + serviceChargeMonthlyCents
        : pricePerMonthCents;
      const rawAccrualCents = Math.round((monthlyAccrualBaseCents * accrualDays) / 30);
      const accrualCents = capAccrualAtUnpaidTotal
        ? Math.min(rawAccrualCents, nextInvoicesTotalCents)
        : rawAccrualCents;
      const unearnedBilledCents = Math.max(0, nextInvoicesTotalCents - accrualCents);

      const bld = lease.room.building;
      const row: DetailedAccrualRow = {
        leaseId: lease.id,
        leaseNumber: lease.leaseNumber,
        buildingId: bld.id,
        buildingName: bld.name,
        buildingCode: bld.code,
        floor: lease.room.floor,
        roomNumber: lease.room.roomNumber,
        tenantName: lease.tenant.fullName,
        tenantBrandName: lease.tenant.brandName ?? null,
        sqmPriceCents,
        areaSqm,
        pricePerMonthCents,
        monthlyRentBeforeVatCents,
        vatEnabled: lease.vatEnabled,
        serviceChargeMonthlyCents,
        contractStartDate: lease.startDate.toISOString(),
        contractEndDate: lease.endDate.toISOString(),
        daysOverdue,
        accrualCents,
        rawAccrualCents,
        nextInvoiceMonths,
        paymentDurationStart,
        paymentDurationEnd,
        nextInvoicesTotalCents,
        unearnedBilledCents,
        isUnderLitigation: lease.isUnderLitigation,
        litigationSince: lease.litigationSince ? lease.litigationSince.toISOString() : null,
        litigationNotes: lease.litigationNotes ?? null,
      };

      let group = groupMap.get(bld.id);
      if (!group) {
        group = {
          buildingId: bld.id,
          buildingName: bld.name,
          buildingCode: bld.code,
          rows: [],
          rowCount: 0,
          litigationCount: 0,
          totalAreaSqm: 0,
          totalPricePerMonthCents: 0,
          totalServiceChargeCents: 0,
          totalAccrualCents: 0,
          totalNextInvoicesCents: 0,
          totalUnearnedCents: 0,
        };
        groupMap.set(bld.id, group);
      }

      group.rows.push(row);
      group.rowCount += 1;
      if (lease.isUnderLitigation) group.litigationCount += 1;
      group.totalAreaSqm = Math.round((group.totalAreaSqm + (areaSqm ?? 0)) * 100) / 100;
      group.totalPricePerMonthCents += pricePerMonthCents;
      group.totalServiceChargeCents += serviceChargeMonthlyCents;
      group.totalAccrualCents += accrualCents;
      group.totalNextInvoicesCents += nextInvoicesTotalCents;
      group.totalUnearnedCents += unearnedBilledCents;
    }

    const buildings = Array.from(groupMap.values())
      .sort(
        (a, b) =>
          (buildingOrder.get(a.buildingId) ?? 999) - (buildingOrder.get(b.buildingId) ?? 999),
      )
      .map((g) => ({
        ...g,
        rows: [...g.rows].sort((a, b) => compareRows(a, b, sortBy)),
      }));

    const totals = buildings.reduce(
      (acc, b) => ({
        rowCount: acc.rowCount + b.rowCount,
        litigationCount: acc.litigationCount + b.litigationCount,
        totalAreaSqm: Math.round((acc.totalAreaSqm + b.totalAreaSqm) * 100) / 100,
        totalPricePerMonthCents: acc.totalPricePerMonthCents + b.totalPricePerMonthCents,
        totalServiceChargeCents: acc.totalServiceChargeCents + b.totalServiceChargeCents,
        totalAccrualCents: acc.totalAccrualCents + b.totalAccrualCents,
        totalNextInvoicesCents: acc.totalNextInvoicesCents + b.totalNextInvoicesCents,
        totalUnearnedCents: acc.totalUnearnedCents + b.totalUnearnedCents,
      }),
      {
        rowCount: 0,
        litigationCount: 0,
        totalAreaSqm: 0,
        totalPricePerMonthCents: 0,
        totalServiceChargeCents: 0,
        totalAccrualCents: 0,
        totalNextInvoicesCents: 0,
        totalUnearnedCents: 0,
      },
    );

    return {
      generatedAt: now.toISOString(),
      asOfDate,
      selectedBuildingId,
      selectedFloor,
      litigationScope,
      minDaysOverdue,
      includeServiceChargeInAccrual,
      capAccrualAtUnpaidTotal,
      calendarMode,
      sortBy,
      availableBuildings,
      availableFloors,
      buildings,
      totals,
    };
  }
}
