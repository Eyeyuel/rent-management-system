import {
  buildLeaseInvoiceSchedule,
  computeCycleInvoiceTotals,
  type LeaseScheduleUtilityInput,
} from '@rent/shared-utils';
import type { Prisma } from '@prisma/client';

export function getStartOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

export function getEndOfUtcDay(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
  );
}

export interface CreatedLeaseChargeSummary {
  id: string;
  periodMonth: string;
  dueDate: Date;
  amountCents: number;
  cycleMonths: number;
}

export async function createScheduledChargesForLease(
  tx: Prisma.TransactionClient,
  params: {
    leaseId: string;
    startDate: Date | string;
    endDate: Date | string;
    paymentFrequencyMonths: number;
    billingDay: number;
    monthlyRentCents: number;
    vatEnabled: boolean;
    withholdingRateBps: number;
    roomSizeSqm: number | null;
    utilities: LeaseScheduleUtilityInput[];
    existingPeriodMonths?: Set<string>;
  },
): Promise<CreatedLeaseChargeSummary[]> {
  const scheduled = buildLeaseInvoiceSchedule({
    startDate: params.startDate,
    endDate: params.endDate,
    paymentFrequencyMonths: params.paymentFrequencyMonths,
    billingDay: params.billingDay,
    monthlyRentCents: params.monthlyRentCents,
    vatEnabled: params.vatEnabled,
    withholdingRateBps: params.withholdingRateBps,
    roomSizeSqm: params.roomSizeSqm,
    utilities: params.utilities,
    existingPeriodMonths: params.existingPeriodMonths,
  });

  const created: CreatedLeaseChargeSummary[] = [];
  for (const inv of scheduled) {
    const row = await tx.rentCharge.create({
      data: {
        leaseId: params.leaseId,
        periodMonth: inv.periodMonth,
        periodStartDate: new Date(inv.periodStartDate),
        periodEndDate: new Date(inv.periodEndDate),
        cycleMonths: inv.cycleMonths,
        dueDate: new Date(inv.dueDate),
        baseRentCents: inv.baseRentCents,
        utilitiesTotalCents: inv.utilitiesTotalCents,
        vatRateBps: inv.vatRateBps,
        vatCents: inv.vatCents,
        withholdingRateBps: inv.withholdingRateBps,
        withholdingCents: inv.withholdingCents,
        amountCents: inv.amountCents,
        status: 'OPEN',
        lineItems: {
          create: inv.lineItems.map((line) => ({
            leaseUtilityConfigId: line.leaseUtilityConfigId,
            lineType: line.lineType,
            label: line.label,
            quantity: line.quantity,
            unitRateCents: line.unitRateCents,
            amountCents: line.amountCents,
            notes: line.notes,
          })),
        },
      },
      select: {
        id: true,
        periodMonth: true,
        dueDate: true,
        amountCents: true,
        cycleMonths: true,
      },
    });
    created.push(row);
  }

  return created;
}

/**
 * Recalculates unpaid future scheduled OPEN invoices (including reversed-payment invoices with
 * net paid <= 0) after lease utilities, tax rates, or building utility templates are updated,
 * while preserving manual per-invoice line items (`leaseUtilityConfigId === null`).
 */
export async function recalculateFutureOpenChargesForLease(
  tx: Prisma.TransactionClient,
  leaseId: string,
  now = new Date(),
  previousLeaseLineItemIds: string[] = [],
): Promise<number> {
  const lease = await tx.lease.findUnique({
    where: { id: leaseId },
    include: {
      room: { select: { sizeSqm: true } },
      utilities: { where: { isEnabled: true }, orderBy: { createdAt: 'asc' } },
    },
  });
  if (!lease) {
    return 0;
  }

  const startOfToday = getStartOfUtcDay(now);
  const candidateCharges = await tx.rentCharge.findMany({
    where: {
      leaseId,
      status: 'OPEN',
      dueDate: { gte: startOfToday },
    },
    select: {
      id: true,
      cycleMonths: true,
      payments: { select: { amountCents: true } },
      lineItems: {
        select: {
          id: true,
          lineType: true,
          leaseUtilityConfigId: true,
          amountCents: true,
        },
      },
    },
  });

  const openFutureCharges = candidateCharges.filter((charge) => {
    const netPaidCents = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
    return netPaidCents <= 0;
  });

  if (openFutureCharges.length === 0) {
    return 0;
  }

  const previousIdSet = new Set(previousLeaseLineItemIds);
  const scheduleUtilities: LeaseScheduleUtilityInput[] = lease.utilities.map((u) => ({
    id: u.id,
    name: u.name,
    lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
    billingMode: u.billingMode,
    fixedAmountCents: u.fixedAmountCents,
    unitRateCents: u.unitRateCents,
    isEnabled: u.isEnabled,
  }));

  for (const charge of openFutureCharges) {
    const totals = computeCycleInvoiceTotals({
      cycleMonths: charge.cycleMonths,
      monthlyRentCents: lease.monthlyRentCents,
      vatEnabled: lease.vatEnabled,
      withholdingRateBps: lease.withholdingRateBps,
      roomSizeSqm: lease.room.sizeSqm,
      utilities: scheduleUtilities,
    });

    const managedIds: string[] = [];
    let manualUtilitiesCents = 0;
    for (const item of charge.lineItems) {
      const isManaged =
        item.lineType === 'BASE_RENT' ||
        item.leaseUtilityConfigId !== null ||
        previousIdSet.has(item.id);
      if (isManaged) {
        managedIds.push(item.id);
      } else {
        manualUtilitiesCents += item.amountCents;
      }
    }

    if (managedIds.length > 0) {
      await tx.chargeLineItem.deleteMany({
        where: { id: { in: managedIds } },
      });
    }

    const combinedUtilitiesTotalCents = totals.utilitiesTotalCents + manualUtilitiesCents;
    const combinedAmountCents = Math.max(
      0,
      totals.baseRentCents +
        totals.vatCents -
        totals.withholdingCents +
        combinedUtilitiesTotalCents,
    );

    await tx.rentCharge.update({
      where: { id: charge.id },
      data: {
        baseRentCents: totals.baseRentCents,
        utilitiesTotalCents: combinedUtilitiesTotalCents,
        vatRateBps: totals.vatRateBps,
        vatCents: totals.vatCents,
        withholdingRateBps: totals.withholdingRateBps,
        withholdingCents: totals.withholdingCents,
        amountCents: combinedAmountCents,
        lineItems: {
          create: totals.lineItems.map((line) => ({
            leaseUtilityConfigId: line.leaseUtilityConfigId,
            lineType: line.lineType,
            label: line.label,
            quantity: line.quantity,
            unitRateCents: line.unitRateCents,
            amountCents: line.amountCents,
            notes: line.notes,
          })),
        },
      },
    });
  }

  return openFutureCharges.length;
}
