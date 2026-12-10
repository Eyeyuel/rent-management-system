import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BRAND_THEME_COLORS } from '@rent/shared-config';
import type {
  AppLanguage,
  BatchNoticeContext,
  BatchPdfPayloadsResult,
  ChargeFilterCounts,
  ChargeLineItemRecord,
  ExpenseListResult,
  ExpenseRecord,
  FinanceOverview,
  PaymentEntryListResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeListResult,
  RentChargeRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import {
  buildExportFileName,
  formatCents,
  formatDualCalendarDate,
  toCents,
} from '@rent/shared-utils';
import type {
  ChargesQuery,
  CreateAdjustmentInput,
  CreateChargeLineItemInput,
  CreateExpenseInput,
  ExpensesQuery,
  PaymentsQuery,
  RecordDepositInput,
  RecordPaymentInput,
  ReversePaymentInput,
  UpdateChargeLineItemInput,
  VoidExpenseInput,
} from '@rent/shared-validation';
import type { Prisma } from '@prisma/client';
import {
  ETHIOPIC_FONT_STACK,
  getBackendTranslations,
  getIntlLocale,
} from '../../common/i18n/backend-i18n.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { getEndOfUtcDay, getStartOfUtcDay } from '../leases/lease-charges.helper.js';
import {
  buildUpcomingPaymentReminders,
  calculateChargeFinancials,
} from './upcoming-reminders.helper.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function generateEntryCode(prefix: string): string {
  const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

function formatBpsPercent(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/\.?0+$/, '');
}

function formatChargeLineMeterInfo(
  line: {
    lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE';
    quantity: number | null;
    previousReading: number | null;
    currentReading: number | null;
    unitRateCents: number | null;
    notes: string | null;
  },
  cycleMonths: number,
  intlLocale: string,
): string {
  if (line.quantity !== null && line.unitRateCents !== null) {
    const isMonthlyUnit =
      line.lineType === 'BASE_RENT' ||
      /\bmonths?\b/i.test(line.notes ?? '') ||
      (!line.notes && line.quantity === cycleMonths);
    if (isMonthlyUnit) {
      return `${line.quantity} mo × ${formatCents(line.unitRateCents, 'ETB', intlLocale)}`;
    }
    const baseSqm = `${line.quantity} m² × ${formatCents(line.unitRateCents, 'ETB', intlLocale)}`;
    return cycleMonths > 1 ? `${baseSqm} × ${cycleMonths} mo` : baseSqm;
  }
  if (line.previousReading !== null && line.currentReading !== null) {
    const rateSuffix =
      line.unitRateCents !== null ? ` @ ${formatCents(line.unitRateCents, 'ETB', intlLocale)}` : '';
    return `${line.previousReading} → ${line.currentReading}${rateSuffix}`;
  }
  return line.lineType === 'BASE_RENT' ? `${cycleMonths} mo` : '—';
}

function compareChargesByPriority(
  a: { id: string; status: 'OPEN' | 'PAID' | 'VOID'; dueDate: Date; periodMonth: string },
  b: { id: string; status: 'OPEN' | 'PAID' | 'VOID'; dueDate: Date; periodMonth: string },
): number {
  const rank = (status: 'OPEN' | 'PAID' | 'VOID'): number =>
    status === 'OPEN' ? 0 : status === 'PAID' ? 1 : 2;
  const statusDiff = rank(a.status) - rank(b.status);
  if (statusDiff !== 0) {
    return statusDiff;
  }

  const dueDiff = a.dueDate.getTime() - b.dueDate.getTime();
  if (a.status === 'OPEN') {
    if (dueDiff !== 0) return dueDiff;
    const periodDiff = a.periodMonth.localeCompare(b.periodMonth);
    if (periodDiff !== 0) return periodDiff;
    return a.id.localeCompare(b.id);
  }

  // PAID and VOID history show newest periods first
  if (dueDiff !== 0) return -dueDiff;
  const periodDiff = b.periodMonth.localeCompare(a.periodMonth);
  if (periodDiff !== 0) return periodDiff;
  return b.id.localeCompare(a.id);
}

function parseOptionalDateBound(
  raw: string | undefined,
  endOfDay: boolean,
  label: string,
): Date | undefined {
  if (!raw?.trim()) {
    return undefined;
  }
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid ${label}`);
  }
  return endOfDay ? getEndOfUtcDay(parsed) : getStartOfUtcDay(parsed);
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private toChargeLineItemRecord(item: {
    id: string;
    chargeId: string;
    leaseUtilityConfigId: string | null;
    lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE';
    label: string;
    quantity: number | null;
    amountCents: number;
    previousReading: number | null;
    currentReading: number | null;
    unitRateCents: number | null;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): ChargeLineItemRecord {
    return {
      id: item.id,
      chargeId: item.chargeId,
      leaseUtilityConfigId: item.leaseUtilityConfigId,
      lineType: item.lineType,
      label: item.label,
      quantity: item.quantity,
      previousReading: item.previousReading,
      currentReading: item.currentReading,
      unitRateCents: item.unitRateCents,
      amountCents: item.amountCents,
      notes: item.notes,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }

  private toRentChargeRecord(c: {
    id: string;
    leaseId: string;
    periodMonth: string;
    periodStartDate: Date | null;
    periodEndDate: Date | null;
    cycleMonths: number;
    dueDate: Date;
    amountCents: number;
    baseRentCents: number;
    utilitiesTotalCents: number;
    vatRateBps: number;
    vatCents: number;
    withholdingRateBps: number;
    withholdingCents: number;
    status: 'OPEN' | 'PAID' | 'VOID';
    notes: string | null;
    createdAt: Date;
    lease: {
      leaseNumber: string;
      room: { roomNumber: string; building: { name: string } };
      tenant: {
        fullName: string;
        brandName: string | null;
        tinNumber: string | null;
        phone?: string | null;
      };
    };
    payments: Array<{ amountCents: number }>;
    lineItems: Array<{
      id: string;
      chargeId: string;
      leaseUtilityConfigId: string | null;
      lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE';
      label: string;
      quantity: number | null;
      amountCents: number;
      previousReading: number | null;
      currentReading: number | null;
      unitRateCents: number | null;
      notes: string | null;
      createdAt: Date;
      updatedAt: Date;
    }>;
  }): RentChargeRecord {
    const paidCents = c.payments.reduce((sum, p) => sum + p.amountCents, 0);
    return {
      id: c.id,
      leaseId: c.leaseId,
      leaseNumber: c.lease.leaseNumber,
      roomNumber: c.lease.room.roomNumber,
      buildingName: c.lease.room.building.name,
      tenantName: c.lease.tenant.fullName,
      tenantBrandName: c.lease.tenant.brandName ?? null,
      tenantTinNumber: c.lease.tenant.tinNumber ?? null,
      tenantPhone: c.lease.tenant.phone ?? null,
      periodMonth: c.periodMonth,
      periodStartDate: c.periodStartDate ? c.periodStartDate.toISOString() : null,
      periodEndDate: c.periodEndDate ? c.periodEndDate.toISOString() : null,
      cycleMonths: c.cycleMonths,
      dueDate: c.dueDate.toISOString(),
      amountCents: c.amountCents,
      baseRentCents: c.baseRentCents,
      utilitiesTotalCents: c.utilitiesTotalCents,
      vatRateBps: c.vatRateBps,
      vatCents: c.vatCents,
      withholdingRateBps: c.withholdingRateBps,
      withholdingCents: c.withholdingCents,
      paidCents,
      outstandingCents: c.status === 'VOID' ? 0 : Math.max(0, c.amountCents - paidCents),
      status: c.status,
      notes: c.notes,
      lineItems: c.lineItems.map((item) => this.toChargeLineItemRecord(item)),
      createdAt: c.createdAt.toISOString(),
    };
  }

  private async recalculateChargeTotals(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    chargeId: string,
  ): Promise<void> {
    const charge = await tx.rentCharge.findUnique({
      where: { id: chargeId },
      include: { lineItems: true },
    });
    if (!charge) {
      return;
    }

    const baseRentLines = charge.lineItems.filter((item) => item.lineType === 'BASE_RENT');
    const baseRentCents =
      baseRentLines.length > 0
        ? baseRentLines.reduce((sum, item) => sum + item.amountCents, 0)
        : charge.baseRentCents;
    const utilitiesTotalCents = charge.lineItems
      .filter((item) => item.lineType === 'UTILITY' || item.lineType === 'SERVICE_FEE')
      .reduce((sum, item) => sum + item.amountCents, 0);

    const { vatCents, withholdingCents, amountCents } = calculateChargeFinancials({
      baseRentCents,
      vatRateBps: charge.vatRateBps,
      withholdingRateBps: charge.withholdingRateBps,
      utilitiesTotalCents,
    });

    await tx.rentCharge.update({
      where: { id: chargeId },
      data: {
        baseRentCents,
        utilitiesTotalCents,
        vatCents,
        withholdingCents,
        amountCents,
      },
    });

    await this.syncChargeStatus(tx, chargeId);
  }

  private toDetailedRentChargeRecord(
    row: Omit<Parameters<FinanceService['toRentChargeRecord']>[0], 'payments'> & {
      payments: Array<Parameters<FinanceService['toPaymentEntryRecord']>[0]>;
    },
  ): RentChargeRecord {
    return {
      ...this.toRentChargeRecord(row),
      payments: row.payments.map((entry) => this.toPaymentEntryRecord(entry)),
    };
  }

  private async getFormattedCharge(chargeId: string): Promise<RentChargeRecord> {
    const row = await this.prisma.rentCharge.findUnique({
      where: { id: chargeId },
      include: {
        lease: {
          include: {
            tenant: {
              select: { fullName: true, brandName: true, tinNumber: true, phone: true },
            },
            room: { include: { building: { select: { name: true } } } },
          },
        },
        payments: {
          include: this.paymentEntryInclude,
          orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        },
        lineItems: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!row) {
      throw new NotFoundException('Rent charge not found');
    }
    return this.toDetailedRentChargeRecord(row);
  }

  private async syncChargeStatus(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    chargeId: string,
  ): Promise<void> {
    const charge = await tx.rentCharge.findUnique({ where: { id: chargeId } });
    if (!charge || charge.status === 'VOID') {
      return;
    }

    const agg = await tx.paymentEntry.aggregate({
      where: { chargeId },
      _sum: { amountCents: true },
    });
    const netPaid = agg._sum.amountCents ?? 0;

    const nextStatus: 'OPEN' | 'PAID' = netPaid >= charge.amountCents ? 'PAID' : 'OPEN';

    if (charge.status !== nextStatus) {
      await tx.rentCharge.update({
        where: { id: chargeId },
        data: { status: nextStatus },
      });
    }
  }

  async getOverview(buildingId?: string): Promise<FinanceOverview> {
    const leaseFilter = buildingId ? { lease: { deletedAt: null, room: { buildingId } } } : {};
    const expenseFilter = buildingId ? { isVoided: false, buildingId } : { isVoided: false };
    const endOfToday = getEndOfUtcDay(new Date());

    const [charges, paymentsAgg, expensesAgg] = await Promise.all([
      this.prisma.rentCharge.findMany({
        where: { status: { not: 'VOID' }, ...leaseFilter },
        select: {
          amountCents: true,
          status: true,
          dueDate: true,
          payments: { select: { amountCents: true } },
        },
      }),
      this.prisma.paymentEntry.aggregate({
        where: {
          ...leaseFilter,
          NOT: [
            { entryType: 'DEPOSIT' as const },
            {
              entryType: 'REVERSAL' as const,
              relatedEntry: { is: { entryType: 'DEPOSIT' as const } },
            },
          ],
        },
        _sum: { amountCents: true },
      }),
      this.prisma.expense.aggregate({
        where: expenseFilter,
        _sum: { amountCents: true },
        _count: { _all: true },
      }),
    ]);

    let totalBilledCents = 0;
    let totalOutstandingCents = 0;
    let openChargeCount = 0;
    let scheduledFutureCents = 0;
    let scheduledChargeCount = 0;

    for (const charge of charges) {
      const paid = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
      const remaining = Math.max(0, charge.amountCents - paid);

      if (charge.status === 'OPEN' && charge.dueDate > endOfToday) {
        scheduledFutureCents += remaining;
        scheduledChargeCount += 1;
        continue;
      }

      totalBilledCents += charge.amountCents;
      if (charge.status === 'OPEN') {
        totalOutstandingCents += remaining;
        openChargeCount += 1;
      }
    }

    const totalCollectedCents = paymentsAgg._sum.amountCents ?? 0;
    const totalExpensesCents = expensesAgg._sum.amountCents ?? 0;
    const expenseCount = expensesAgg._count._all;

    return {
      totalBilledCents,
      totalCollectedCents,
      totalOutstandingCents,
      totalExpensesCents,
      expenseCount,
      netOperatingCents: totalCollectedCents - totalExpensesCents,
      openChargeCount,
      scheduledFutureCents,
      scheduledChargeCount,
    };
  }

  async listCharges(query: ChargesQuery): Promise<RentChargeListResult> {
    const now = new Date();
    const startOfToday = getStartOfUtcDay(now);
    const endOfToday = getEndOfUtcDay(now);
    const dueSoonDays = query.dueSoonDays ?? 10;
    const endOfDueSoon = getEndOfUtcDay(
      new Date(startOfToday.getTime() + dueSoonDays * 86_400_000),
    );

    const baseConditions: Prisma.RentChargeWhereInput[] = [];
    if (query.leaseId) {
      baseConditions.push({ leaseId: query.leaseId });
    }
    if (query.buildingId) {
      baseConditions.push({ lease: { room: { buildingId: query.buildingId } } });
    }
    if (query.periodMonth) {
      baseConditions.push({ periodMonth: query.periodMonth });
    }

    const dueFrom = parseOptionalDateBound(query.dueFrom, false, 'dueFrom');
    const dueTo = parseOptionalDateBound(query.dueTo, true, 'dueTo');
    if (dueFrom || dueTo) {
      baseConditions.push({
        dueDate: {
          ...(dueFrom ? { gte: dueFrom } : {}),
          ...(dueTo ? { lte: dueTo } : {}),
        },
      });
    }

    if (query.search) {
      baseConditions.push({
        OR: [
          { periodMonth: { contains: query.search } },
          { lease: { leaseNumber: { contains: query.search } } },
          { lease: { tenant: { fullName: { contains: query.search } } } },
          { lease: { tenant: { brandName: { contains: query.search } } } },
          { lease: { tenant: { phone: { contains: query.search } } } },
          { lease: { room: { roomNumber: { contains: query.search } } } },
          { lease: { room: { building: { name: { contains: query.search } } } } },
        ],
      });
    }

    const baseWhere: Prisma.RentChargeWhereInput =
      baseConditions.length > 0 ? { AND: baseConditions } : {};

    const filterConditions: Prisma.RentChargeWhereInput[] = [...baseConditions];
    if (query.status) {
      filterConditions.push({ status: query.status });
    }

    const bucket = query.bucket ?? 'all';
    if (bucket === 'overdue') {
      filterConditions.push({ status: 'OPEN', dueDate: { lt: startOfToday } });
    } else if (bucket === 'due_today') {
      filterConditions.push({
        status: 'OPEN',
        dueDate: { gte: startOfToday, lte: endOfToday },
      });
    } else if (bucket === 'due_soon') {
      filterConditions.push({
        status: 'OPEN',
        dueDate: { gte: startOfToday, lte: endOfDueSoon },
      });
    } else if (bucket === 'upcoming') {
      filterConditions.push({ status: 'OPEN', dueDate: { gt: endOfToday } });
    } else if (bucket === 'paid') {
      filterConditions.push({ status: 'PAID' });
    } else if (bucket === 'void') {
      filterConditions.push({ status: 'VOID' });
    }

    const where: Prisma.RentChargeWhereInput =
      filterConditions.length > 0 ? { AND: filterConditions } : {};

    const sortBy = query.sortBy ?? 'priority';
    const skip = (query.page - 1) * query.pageSize;

    const chargeInclude = {
      lease: {
        include: {
          tenant: {
            select: { fullName: true, brandName: true, tinNumber: true, phone: true },
          },
          room: { include: { building: { select: { name: true } } } },
        },
      },
      payments: { select: { amountCents: true } },
      lineItems: { orderBy: { createdAt: 'asc' as const } },
    };

    const [filteredTotalsRows, facetRows] = await Promise.all([
      this.prisma.rentCharge.findMany({
        where,
        select: {
          id: true,
          status: true,
          dueDate: true,
          periodMonth: true,
          amountCents: true,
          payments: { select: { amountCents: true } },
        },
      }),
      this.prisma.rentCharge.findMany({
        where: baseWhere,
        select: {
          status: true,
          dueDate: true,
        },
      }),
    ]);

    const rows = await (async () => {
      if (sortBy === 'priority') {
        const sortedIds = [...filteredTotalsRows]
          .sort(compareChargesByPriority)
          .slice(skip, skip + query.pageSize)
          .map((r) => r.id);

        if (sortedIds.length === 0) {
          return [];
        }
        const fetched = await this.prisma.rentCharge.findMany({
          where: { id: { in: sortedIds } },
          include: chargeInclude,
        });
        const rowById = new Map(fetched.map((row) => [row.id, row]));
        return sortedIds
          .map((id) => rowById.get(id))
          .filter((r): r is NonNullable<typeof r> => Boolean(r));
      }

      const orderBy: Prisma.RentChargeOrderByWithRelationInput[] =
        sortBy === 'dueDateDesc'
          ? [{ dueDate: 'desc' }, { periodMonth: 'desc' }]
          : sortBy === 'amountDesc'
            ? [{ amountCents: 'desc' }, { dueDate: 'asc' }]
            : sortBy === 'tenantAsc'
              ? [{ lease: { tenant: { fullName: 'asc' } } }, { dueDate: 'asc' }]
              : [{ dueDate: 'asc' }, { periodMonth: 'asc' }];

      return this.prisma.rentCharge.findMany({
        where,
        include: chargeInclude,
        orderBy,
        skip,
        take: query.pageSize,
      });
    })();

    const counts: ChargeFilterCounts = {
      all: facetRows.length,
      overdue: 0,
      dueToday: 0,
      dueSoon: 0,
      upcoming: 0,
      paid: 0,
      void: 0,
    };

    for (const row of facetRows) {
      if (row.status === 'PAID') {
        counts.paid += 1;
        continue;
      }
      if (row.status === 'VOID') {
        counts.void += 1;
        continue;
      }
      const dueMs = row.dueDate.getTime();
      if (dueMs < startOfToday.getTime()) {
        counts.overdue += 1;
      } else {
        counts.upcoming += 1;
        if (dueMs <= endOfToday.getTime()) {
          counts.dueToday += 1;
        }
        if (dueMs <= endOfDueSoon.getTime()) {
          counts.dueSoon += 1;
        }
      }
    }

    let totalBilledCents = 0;
    let totalPaidCents = 0;
    let totalOutstandingCents = 0;
    for (const row of filteredTotalsRows) {
      const paid = row.payments.reduce((sum, p) => sum + p.amountCents, 0);
      totalBilledCents += row.amountCents;
      totalPaidCents += paid;
      if (row.status !== 'VOID') {
        totalOutstandingCents += Math.max(0, row.amountCents - paid);
      }
    }

    return {
      items: rows.map((row) => this.toRentChargeRecord(row)),
      total: filteredTotalsRows.length,
      page: query.page,
      pageSize: query.pageSize,
      counts,
      summary: {
        totalBilledCents,
        totalPaidCents,
        totalOutstandingCents,
      },
    };
  }

  async getChargeById(chargeId: string): Promise<RentChargeRecord> {
    return this.getFormattedCharge(chargeId);
  }

  private assertChargeEditable(status: 'OPEN' | 'PAID' | 'VOID'): void {
    if (status === 'PAID') {
      throw new BadRequestException(
        'Paid invoices are locked and read-only. Reverse the payment first to modify this invoice.',
      );
    }
    if (status === 'VOID') {
      throw new BadRequestException('Voided invoices cannot be modified.');
    }
  }

  async addChargeLineItem(
    chargeId: string,
    input: CreateChargeLineItemInput,
    actorId: string,
  ): Promise<RentChargeRecord> {
    const existing = await this.prisma.rentCharge.findUnique({ where: { id: chargeId } });
    if (!existing) {
      throw new NotFoundException('Rent charge not found');
    }
    this.assertChargeEditable(existing.status);

    if (
      input.previousReading !== undefined &&
      input.currentReading !== undefined &&
      input.currentReading < input.previousReading
    ) {
      throw new BadRequestException('Current reading cannot be less than previous reading');
    }

    const amountCents = toCents(input.amount);
    const unitRateCents = input.unitRate !== undefined ? toCents(input.unitRate) : null;

    await this.prisma.$transaction(async (tx) => {
      const created = await tx.chargeLineItem.create({
        data: {
          chargeId,
          lineType: input.lineType,
          label: input.label,
          amountCents,
          previousReading: input.previousReading ?? null,
          currentReading: input.currentReading ?? null,
          unitRateCents,
          notes: input.notes ?? null,
        },
      });

      await this.recalculateChargeTotals(tx, chargeId);

      await this.auditService.record(
        {
          action: 'CHARGE_LINE_ADD',
          entityType: 'RentCharge',
          entityId: chargeId,
          performedByUserId: actorId,
          metadata: {
            lineItemId: created.id,
            lineType: created.lineType,
            label: created.label,
            amountCents: created.amountCents,
          },
        },
        tx,
      );
    });

    return this.getFormattedCharge(chargeId);
  }

  async updateChargeLineItem(
    chargeId: string,
    itemId: string,
    input: UpdateChargeLineItemInput,
    actorId: string,
  ): Promise<RentChargeRecord> {
    const lineItem = await this.prisma.chargeLineItem.findUnique({
      where: { id: itemId },
      include: { charge: true },
    });
    if (!lineItem || lineItem.chargeId !== chargeId) {
      throw new NotFoundException('Charge line item not found');
    }
    this.assertChargeEditable(lineItem.charge.status);
    if (lineItem.lineType === 'BASE_RENT') {
      throw new BadRequestException('Base rent line item cannot be modified');
    }

    const amountCents = toCents(input.amount);
    const nextNotes =
      input.notes !== undefined
        ? input.notes
        : lineItem.leaseUtilityConfigId
          ? null
          : lineItem.notes;

    await this.prisma.$transaction(async (tx) => {
      await tx.chargeLineItem.update({
        where: { id: itemId },
        data: {
          label: input.label,
          lineType: input.lineType,
          amountCents,
          notes: nextNotes,
          // Detach as manual per-invoice override so future lease updates do not overwrite it
          leaseUtilityConfigId: null,
          quantity: null,
          unitRateCents: null,
          previousReading: null,
          currentReading: null,
        },
      });

      await this.recalculateChargeTotals(tx, chargeId);

      await this.auditService.record(
        {
          action: 'CHARGE_LINE_UPDATE',
          entityType: 'RentCharge',
          entityId: chargeId,
          performedByUserId: actorId,
          metadata: {
            lineItemId: itemId,
            previousLabel: lineItem.label,
            label: input.label,
            lineType: input.lineType,
            previousAmountCents: lineItem.amountCents,
            amountCents,
          },
        },
        tx,
      );
    });

    return this.getFormattedCharge(chargeId);
  }

  async removeChargeLineItem(
    chargeId: string,
    itemId: string,
    actorId: string,
  ): Promise<RentChargeRecord> {
    const lineItem = await this.prisma.chargeLineItem.findUnique({
      where: { id: itemId },
      include: { charge: true },
    });
    if (!lineItem || lineItem.chargeId !== chargeId) {
      throw new NotFoundException('Charge line item not found');
    }
    this.assertChargeEditable(lineItem.charge.status);
    if (lineItem.lineType === 'BASE_RENT') {
      throw new BadRequestException('Base rent line item cannot be removed');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.chargeLineItem.delete({ where: { id: itemId } });

      await this.recalculateChargeTotals(tx, chargeId);

      await this.auditService.record(
        {
          action: 'CHARGE_LINE_REMOVE',
          entityType: 'RentCharge',
          entityId: chargeId,
          performedByUserId: actorId,
          metadata: {
            lineItemId: itemId,
            lineType: lineItem.lineType,
            label: lineItem.label,
            amountCents: lineItem.amountCents,
          },
        },
        tx,
      );
    });

    return this.getFormattedCharge(chargeId);
  }

  async listUpcomingPaymentReminders(
    buildingId?: string,
    withinDays = 10,
  ): Promise<UpcomingPaymentReminderRecord[]> {
    const activeLeases = await this.prisma.lease.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        ...(buildingId ? { room: { buildingId } } : {}),
      },
      include: {
        tenant: { select: { id: true, fullName: true, phone: true } },
        room: {
          include: {
            building: { select: { id: true, name: true } },
          },
        },
        utilities: true,
        charges: {
          where: { status: { not: 'VOID' } },
          include: { payments: { select: { amountCents: true } } },
        },
      },
      orderBy: { room: { roomNumber: 'asc' } },
    });

    return buildUpcomingPaymentReminders(
      activeLeases.map((lease) => ({
        id: lease.id,
        leaseNumber: lease.leaseNumber,
        billingDay: lease.billingDay,
        buildingId: lease.room.building.id,
        buildingName: lease.room.building.name,
        roomId: lease.room.id,
        roomNumber: lease.room.roomNumber,
        tenantId: lease.tenant.id,
        tenantName: lease.tenant.fullName,
        tenantPhone: lease.tenant.phone,
        charges: lease.charges.map((c) => ({
          id: c.id,
          periodMonth: c.periodMonth,
          periodStartDate: c.periodStartDate,
          periodEndDate: c.periodEndDate,
          cycleMonths: c.cycleMonths,
          dueDate: c.dueDate,
          amountCents: c.amountCents,
          paidCents: c.payments.reduce((sum, p) => sum + p.amountCents, 0),
          status: c.status,
        })),
      })),
      { withinDays },
    );
  }

  private readonly paymentEntryInclude = {
    lease: {
      include: {
        tenant: { select: { fullName: true, brandName: true, tinNumber: true, phone: true } },
        room: { include: { building: { select: { name: true } } } },
      },
    },
    charge: { select: { periodMonth: true } },
    relatedEntry: { select: { entryNumber: true } },
    reversals: { select: { id: true, entryNumber: true }, orderBy: { createdAt: 'desc' as const } },
    recordedBy: { select: { username: true } },
  } satisfies Prisma.PaymentEntryInclude;

  private toPaymentEntryRecord(entry: {
    id: string;
    entryNumber: string;
    entryType: 'PAYMENT' | 'REVERSAL' | 'ADJUSTMENT' | 'DEPOSIT';
    leaseId: string;
    chargeId: string | null;
    relatedEntryId: string | null;
    amountCents: number;
    paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CHECK';
    bankName: string | null;
    chequeNumber: string | null;
    referenceNumber: string | null;
    paidAt: Date;
    depositDate: Date | null;
    reason: string | null;
    createdAt: Date;
    lease: {
      leaseNumber: string;
      tenant: {
        fullName: string;
        brandName: string | null;
        tinNumber: string | null;
        phone?: string | null;
      };
      room: { roomNumber: string; building: { name: string } };
    };
    charge: { periodMonth: string } | null;
    relatedEntry: { entryNumber: string } | null;
    reversals: Array<{ id: string; entryNumber?: string }>;
    recordedBy: { username: string } | null;
  }): PaymentEntryRecord {
    return {
      id: entry.id,
      entryNumber: entry.entryNumber,
      entryType: entry.entryType,
      leaseId: entry.leaseId,
      leaseNumber: entry.lease.leaseNumber,
      roomNumber: entry.lease.room.roomNumber,
      buildingName: entry.lease.room.building.name,
      tenantName: entry.lease.tenant.fullName,
      tenantBrandName: entry.lease.tenant.brandName ?? null,
      tenantTinNumber: entry.lease.tenant.tinNumber ?? null,
      tenantPhone: entry.lease.tenant.phone ?? null,
      chargeId: entry.chargeId,
      chargePeriodMonth: entry.charge?.periodMonth ?? null,
      relatedEntryId: entry.relatedEntryId,
      relatedEntryNumber: entry.relatedEntry?.entryNumber ?? null,
      amountCents: entry.amountCents,
      paymentMethod: entry.paymentMethod,
      bankName: entry.bankName,
      chequeNumber: entry.chequeNumber,
      referenceNumber: entry.referenceNumber,
      paidAt: entry.paidAt.toISOString(),
      depositDate: entry.depositDate ? entry.depositDate.toISOString() : null,
      reason: entry.reason,
      recordedByUsername: entry.recordedBy?.username ?? null,
      isReversed: entry.reversals.length > 0,
      reversalEntryId: entry.reversals[0]?.id ?? null,
      reversalEntryNumber: entry.reversals[0]?.entryNumber ?? null,
      createdAt: entry.createdAt.toISOString(),
    };
  }

  private async getFormattedEntry(id: string): Promise<PaymentEntryRecord> {
    const entry = await this.prisma.paymentEntry.findUniqueOrThrow({
      where: { id },
      include: this.paymentEntryInclude,
    });

    return this.toPaymentEntryRecord(entry);
  }

  async getPaymentById(id: string): Promise<PaymentEntryRecord> {
    const entry = await this.prisma.paymentEntry.findUnique({
      where: { id },
      include: this.paymentEntryInclude,
    });
    if (!entry) {
      throw new NotFoundException('Payment entry not found');
    }

    return this.toPaymentEntryRecord(entry);
  }

  private async getOrderedPaymentEntries(paymentIds: string[]): Promise<PaymentEntryRecord[]> {
    const uniqueIds = Array.from(new Set(paymentIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      throw new BadRequestException('At least one paymentId is required');
    }

    const rows = await this.prisma.paymentEntry.findMany({
      where: { id: { in: uniqueIds } },
      include: this.paymentEntryInclude,
    });

    const rowMap = new Map(rows.map((r) => [r.id, r]));
    const ordered = uniqueIds
      .map((id) => rowMap.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    if (ordered.length === 0) {
      throw new NotFoundException('No matching payment entries found');
    }

    return ordered.map((entry) => this.toPaymentEntryRecord(entry));
  }

  async listPayments(query: PaymentsQuery): Promise<PaymentEntryListResult> {
    const conditions: Prisma.PaymentEntryWhereInput[] = [];

    if (query.leaseId) {
      conditions.push({ leaseId: query.leaseId });
    }
    if (query.chargeId) {
      conditions.push({ chargeId: query.chargeId });
    }
    if (query.buildingId) {
      conditions.push({ lease: { room: { buildingId: query.buildingId } } });
    }
    if (query.entryType) {
      conditions.push({ entryType: query.entryType });
    }
    if (query.paymentMethod) {
      conditions.push({ paymentMethod: query.paymentMethod });
    }

    const dateFrom = parseOptionalDateBound(query.dateFrom, false, 'dateFrom');
    const dateTo = parseOptionalDateBound(query.dateTo, true, 'dateTo');
    if (dateFrom || dateTo) {
      conditions.push({
        paidAt: {
          ...(dateFrom ? { gte: dateFrom } : {}),
          ...(dateTo ? { lte: dateTo } : {}),
        },
      });
    }

    if (query.search) {
      conditions.push({
        OR: [
          { entryNumber: { contains: query.search } },
          { bankName: { contains: query.search } },
          { chequeNumber: { contains: query.search } },
          { referenceNumber: { contains: query.search } },
          { lease: { leaseNumber: { contains: query.search } } },
          { lease: { room: { roomNumber: { contains: query.search } } } },
          { lease: { tenant: { fullName: { contains: query.search } } } },
          { lease: { tenant: { phone: { contains: query.search } } } },
        ],
      });
    }

    const where: Prisma.PaymentEntryWhereInput = conditions.length > 0 ? { AND: conditions } : {};
    const sortBy = query.sortBy ?? 'paidAtDesc';
    const orderBy: Prisma.PaymentEntryOrderByWithRelationInput[] =
      sortBy === 'paidAtAsc'
        ? [{ paidAt: 'asc' }, { createdAt: 'asc' }]
        : sortBy === 'amountDesc'
          ? [{ amountCents: 'desc' }, { paidAt: 'desc' }]
          : [{ paidAt: 'desc' }, { createdAt: 'desc' }];

    const skip = (query.page - 1) * query.pageSize;
    const [rows, summaryRows] = await Promise.all([
      this.prisma.paymentEntry.findMany({
        where,
        include: this.paymentEntryInclude,
        orderBy,
        skip,
        take: query.pageSize,
      }),
      this.prisma.paymentEntry.findMany({
        where,
        select: {
          entryType: true,
          amountCents: true,
          relatedEntry: { select: { entryType: true } },
        },
      }),
    ]);

    let totalNetAmountCents = 0;
    let totalRentCollectedCents = 0;
    let totalDepositsHeldCents = 0;
    let paymentCount = 0;
    let depositCount = 0;
    let reversalCount = 0;
    for (const entry of summaryRows) {
      totalNetAmountCents += entry.amountCents;
      const isDepositFamily =
        entry.entryType === 'DEPOSIT' ||
        (entry.entryType === 'REVERSAL' && entry.relatedEntry?.entryType === 'DEPOSIT');
      if (isDepositFamily) {
        totalDepositsHeldCents += entry.amountCents;
      } else {
        totalRentCollectedCents += entry.amountCents;
      }
      if (entry.entryType === 'PAYMENT') paymentCount += 1;
      else if (entry.entryType === 'DEPOSIT') depositCount += 1;
      else if (entry.entryType === 'REVERSAL') reversalCount += 1;
    }

    return {
      items: rows.map((entry) => this.toPaymentEntryRecord(entry)),
      total: summaryRows.length,
      page: query.page,
      pageSize: query.pageSize,
      summary: {
        totalNetAmountCents,
        totalRentCollectedCents,
        totalDepositsHeldCents,
        paymentCount,
        depositCount,
        reversalCount,
      },
    };
  }

  private parsePaymentDates(
    paidAtRaw?: string | null,
    depositDateRaw?: string | null,
  ): {
    paidAt: Date;
    depositDate: Date | null;
  } {
    const paidAt = paidAtRaw ? new Date(paidAtRaw) : new Date();
    if (Number.isNaN(paidAt.getTime())) {
      throw new BadRequestException('Invalid payment date');
    }

    let depositDate: Date | null = null;
    if (depositDateRaw) {
      depositDate = new Date(depositDateRaw);
      if (Number.isNaN(depositDate.getTime())) {
        throw new BadRequestException('Invalid deposit date');
      }
    }

    return { paidAt, depositDate };
  }

  async recordPayment(input: RecordPaymentInput, actorId: string): Promise<PaymentEntryRecord> {
    const lease = await this.prisma.lease.findFirst({
      where: { id: input.leaseId, deletedAt: null },
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }

    const { paidAt, depositDate } = this.parsePaymentDates(input.paidAt, input.depositDate);

    const amountCents = toCents(input.amount);
    const entryNumber = generateEntryCode('RCPT');

    const createdId = await this.prisma.$transaction(async (tx) => {
      const charge = await tx.rentCharge.findFirst({
        where: { id: input.chargeId, leaseId: input.leaseId },
      });
      if (!charge) {
        throw new BadRequestException('Selected charge does not belong to this lease');
      }
      if (charge.status === 'VOID') {
        throw new BadRequestException('Cannot apply payment to a voided charge');
      }
      if (charge.status === 'PAID') {
        throw new BadRequestException('This invoice is already paid');
      }

      const paidAgg = await tx.paymentEntry.aggregate({
        where: { chargeId: charge.id },
        _sum: { amountCents: true },
      });
      const alreadyPaidCents = Math.max(0, paidAgg._sum.amountCents ?? 0);
      const requiredAmountCents = Math.max(0, charge.amountCents - alreadyPaidCents);
      if (requiredAmountCents <= 0) {
        throw new BadRequestException('This invoice is already paid');
      }
      if (amountCents !== requiredAmountCents) {
        throw new BadRequestException(
          'Partial payments are not allowed. Payment must equal the exact unpaid invoice amount.',
        );
      }

      const entry = await tx.paymentEntry.create({
        data: {
          entryNumber,
          entryType: 'PAYMENT',
          leaseId: input.leaseId,
          chargeId: input.chargeId,
          amountCents,
          paymentMethod: input.paymentMethod,
          bankName: input.bankName ?? null,
          chequeNumber: input.chequeNumber ?? null,
          referenceNumber: input.referenceNumber ?? null,
          paidAt,
          depositDate,
          reason: input.reason ?? null,
          recordedByUserId: actorId,
        },
      });

      await this.syncChargeStatus(tx, input.chargeId);

      await this.auditService.record(
        {
          action: 'LEDGER_PAYMENT',
          entityType: 'PaymentEntry',
          entityId: entry.id,
          performedByUserId: actorId,
          metadata: {
            entryNumber,
            leaseId: input.leaseId,
            chargeId: input.chargeId,
            amountCents,
            paymentMethod: input.paymentMethod,
            bankName: input.bankName ?? null,
            chequeNumber: input.chequeNumber ?? null,
            depositDate: depositDate ? depositDate.toISOString() : null,
          },
        },
        tx,
      );

      return entry.id;
    });

    return this.getFormattedEntry(createdId);
  }

  async recordDeposit(input: RecordDepositInput, actorId: string): Promise<PaymentEntryRecord> {
    const lease = await this.prisma.lease.findFirst({
      where: { id: input.leaseId, deletedAt: null },
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }

    const { paidAt, depositDate } = this.parsePaymentDates(input.paidAt, input.depositDate);
    const amountCents = toCents(input.amount);
    const entryNumber = generateEntryCode('DEP');

    const createdId = await this.prisma.$transaction(async (tx) => {
      const entry = await tx.paymentEntry.create({
        data: {
          entryNumber,
          entryType: 'DEPOSIT',
          leaseId: input.leaseId,
          chargeId: null,
          amountCents,
          paymentMethod: input.paymentMethod,
          bankName: input.bankName ?? null,
          chequeNumber: input.chequeNumber ?? null,
          referenceNumber: input.referenceNumber ?? null,
          paidAt,
          depositDate,
          reason: input.reason ?? null,
          recordedByUserId: actorId,
        },
      });

      await this.auditService.record(
        {
          action: 'DEPOSIT_RECORDED',
          entityType: 'PaymentEntry',
          entityId: entry.id,
          performedByUserId: actorId,
          metadata: {
            entryNumber,
            leaseId: input.leaseId,
            amountCents,
            paymentMethod: input.paymentMethod,
            bankName: input.bankName ?? null,
            referenceNumber: input.referenceNumber ?? null,
          },
        },
        tx,
      );

      return entry.id;
    });

    return this.getFormattedEntry(createdId);
  }

  async reversePayment(
    paymentId: string,
    input: ReversePaymentInput,
    actorId: string,
  ): Promise<PaymentEntryRecord> {
    const original = await this.prisma.paymentEntry.findUnique({
      where: { id: paymentId },
      include: { reversals: { select: { id: true } } },
    });
    if (!original) {
      throw new NotFoundException('Payment entry not found');
    }
    if (original.entryType !== 'PAYMENT' && original.entryType !== 'DEPOSIT') {
      throw new BadRequestException('Only PAYMENT or DEPOSIT entries can be reversed');
    }
    if (original.reversals.length > 0) {
      throw new ConflictException(`Payment ${original.entryNumber} has already been reversed`);
    }

    const entryNumber = generateEntryCode('REV');
    const createdId = await this.prisma.$transaction(async (tx) => {
      const reversal = await tx.paymentEntry.create({
        data: {
          entryNumber,
          entryType: 'REVERSAL',
          leaseId: original.leaseId,
          chargeId: original.chargeId,
          relatedEntryId: original.id,
          amountCents: -original.amountCents,
          paymentMethod: original.paymentMethod,
          referenceNumber: original.entryNumber,
          paidAt: new Date(),
          reason: input.reason,
          recordedByUserId: actorId,
        },
      });

      if (original.chargeId) {
        await this.syncChargeStatus(tx, original.chargeId);
      }

      await this.auditService.record(
        {
          action: 'LEDGER_REVERSAL',
          entityType: 'PaymentEntry',
          entityId: reversal.id,
          performedByUserId: actorId,
          metadata: {
            entryNumber,
            reversedEntryId: original.id,
            reversedEntryNumber: original.entryNumber,
            amountCents: reversal.amountCents,
            reason: input.reason,
          },
        },
        tx,
      );

      return reversal.id;
    });

    return this.getFormattedEntry(createdId);
  }

  async createAdjustment(
    input: CreateAdjustmentInput,
    actorId: string,
  ): Promise<PaymentEntryRecord> {
    const lease = await this.prisma.lease.findFirst({
      where: { id: input.leaseId, deletedAt: null },
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }

    const amountCents = toCents(input.amount);
    const entryNumber = generateEntryCode('ADJ');

    const createdId = await this.prisma.$transaction(async (tx) => {
      const adjustment = await tx.paymentEntry.create({
        data: {
          entryNumber,
          entryType: 'ADJUSTMENT',
          leaseId: input.leaseId,
          chargeId: input.chargeId ?? null,
          amountCents,
          paymentMethod: 'CASH',
          paidAt: new Date(),
          reason: input.reason,
          recordedByUserId: actorId,
        },
      });

      if (input.chargeId) {
        await this.syncChargeStatus(tx, input.chargeId);
      }

      await this.auditService.record(
        {
          action: 'LEDGER_ADJUSTMENT',
          entityType: 'PaymentEntry',
          entityId: adjustment.id,
          performedByUserId: actorId,
          metadata: {
            entryNumber,
            leaseId: input.leaseId,
            amountCents,
            reason: input.reason,
          },
        },
        tx,
      );

      return adjustment.id;
    });

    return this.getFormattedEntry(createdId);
  }

  private buildReceiptStyles(): string {
    return `
    @page { size: A5 landscape; margin: 14mm; }
    body { font-family: ${ETHIOPIC_FONT_STACK}; color: ${BRAND_THEME_COLORS.textHex}; font-size: 12px; margin: 0; }
    .receipt-page { page-break-after: always; }
    .receipt-page:last-child { page-break-after: auto; }
    .box { border: 2px solid ${BRAND_THEME_COLORS.primaryHex}; border-radius: 8px; padding: 18px 22px; }
    .top { display: flex; justify-content: space-between; border-bottom: 1px solid ${BRAND_THEME_COLORS.borderHex}; padding-bottom: 10px; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 18px; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .badge { font-weight: 700; color: ${BRAND_THEME_COLORS.primaryHex}; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    td { padding: 6px 4px; border-bottom: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; }
    .label { width: 35%; font-weight: 600; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .amount { font-size: 18px; font-weight: 700; color: ${BRAND_THEME_COLORS.secondaryHex}; }
    .footer { margin-top: 18px; font-size: 10px; color: ${BRAND_THEME_COLORS.subtleTextHex}; display: flex; justify-content: space-between; }`;
  }

  private renderReceiptBodyHtml(entry: PaymentEntryRecord, locale: AppLanguage): string {
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const entryTypeLabel = dict.statusMap[entry.entryType] ?? entry.entryType;
    const methodLabel = dict.statusMap[entry.paymentMethod] ?? entry.paymentMethod;
    const recordedUser = entry.recordedByUsername ?? dict.receipt.systemUser;
    const paidDual = formatDualCalendarDate(entry.paidAt, locale);
    const paidDateText = paidDual.ec
      ? `${paidDual.gc} (${paidDual.ec})`
      : entry.paidAt.slice(0, 10);
    const showDepositDate =
      Boolean(entry.depositDate) &&
      (entry.paymentMethod === 'CHECK' ||
        entry.depositDate!.slice(0, 10) !== entry.paidAt.slice(0, 10));
    const depositDual = showDepositDate ? formatDualCalendarDate(entry.depositDate!, locale) : null;
    const depositDateText = depositDual
      ? depositDual.ec
        ? `${depositDual.gc} (${depositDual.ec})`
        : entry.depositDate!.slice(0, 10)
      : null;
    const tenantDisplay =
      entry.tenantBrandName && entry.tenantBrandName !== entry.tenantName
        ? `${entry.tenantName} (${entry.tenantBrandName})`
        : entry.tenantName;

    return `<section class="receipt-page">
  <div class="box">
    <div class="top">
      <div>
        <h1>${escapeHtml(dict.appName)}</h1>
        <div>${escapeHtml(dict.receipt.subtitle)}</div>
      </div>
      <div class="badge">${escapeHtml(entry.entryNumber)} (${escapeHtml(entryTypeLabel)})</div>
    </div>
    <table>
      <tr><td class="label">${escapeHtml(dict.receipt.date)}</td><td>${escapeHtml(paidDateText)}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.tenant)}</td><td>${escapeHtml(tenantDisplay)}</td></tr>
      ${entry.tenantTinNumber ? `<tr><td class="label">${escapeHtml(dict.receipt.tin)}</td><td>${escapeHtml(entry.tenantTinNumber)}</td></tr>` : ''}
      <tr><td class="label">${escapeHtml(dict.receipt.propertyRoom)}</td><td>${escapeHtml(entry.buildingName)} — ${escapeHtml(dict.roomPrefix)} ${escapeHtml(entry.roomNumber)}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.leaseRef)}</td><td>${escapeHtml(entry.leaseNumber)}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.paymentMethod)}</td><td>${escapeHtml(methodLabel)}</td></tr>
      ${entry.bankName ? `<tr><td class="label">${escapeHtml(dict.receipt.bank)}</td><td>${escapeHtml(entry.bankName)}</td></tr>` : ''}
      ${entry.chequeNumber ? `<tr><td class="label">${escapeHtml(dict.receipt.chequeNumber)}</td><td>${escapeHtml(entry.chequeNumber)}</td></tr>` : ''}
      ${entry.referenceNumber ? `<tr><td class="label">${escapeHtml(dict.receipt.referenceNumber)}</td><td>${escapeHtml(entry.referenceNumber)}</td></tr>` : ''}
      ${depositDateText ? `<tr><td class="label">${escapeHtml(dict.receipt.depositDate)}</td><td>${escapeHtml(depositDateText)}</td></tr>` : ''}
      ${entry.chargePeriodMonth ? `<tr><td class="label">${escapeHtml(dict.receipt.appliedPeriod)}</td><td>${escapeHtml(entry.chargePeriodMonth)}</td></tr>` : ''}
      ${entry.reason ? `<tr><td class="label">${escapeHtml(dict.receipt.notesReason)}</td><td>${escapeHtml(entry.reason)}</td></tr>` : ''}
      <tr><td class="label">${escapeHtml(dict.receipt.amount)}</td><td class="amount">${escapeHtml(formatCents(entry.amountCents, 'ETB', intlLocale))}</td></tr>
    </table>
    <div class="footer">
      <span>${escapeHtml(dict.receipt.recordedBy(recordedUser))}</span>
      <span>${escapeHtml(dict.receipt.appendOnlyFooter)}</span>
    </div>
  </div>
</section>`;
  }

  private buildReceiptPayload(entry: PaymentEntryRecord, locale: AppLanguage): PdfTemplatePayload {
    const dict = getBackendTranslations(locale);
    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.receipt.pageTitle(entry.entryNumber))}</title>
  <style>${this.buildReceiptStyles()}</style>
</head>
<body>
${this.renderReceiptBodyHtml(entry, locale)}
</body>
</html>`;

    return {
      html,
      defaultFileName: buildExportFileName(
        [
          'Receipt',
          entry.entryNumber,
          entry.tenantName,
          `Rm${entry.roomNumber}`,
          entry.paidAt.slice(0, 10),
          locale,
        ],
        '.pdf',
      ),
    };
  }

  async getReceiptHtml(entryId: string, locale: AppLanguage = 'en'): Promise<PdfTemplatePayload> {
    const entry = await this.getFormattedEntry(entryId);
    return this.buildReceiptPayload(entry, locale);
  }

  async getBatchReceiptItems(
    paymentIds: string[],
    locale: AppLanguage = 'en',
  ): Promise<BatchPdfPayloadsResult> {
    const entries = await this.getOrderedPaymentEntries(paymentIds);
    return {
      items: entries.map((entry) => this.buildReceiptPayload(entry, locale)),
    };
  }

  async getBatchReceiptsHtml(
    paymentIds: string[],
    locale: AppLanguage = 'en',
  ): Promise<PdfTemplatePayload> {
    const entries = await this.getOrderedPaymentEntries(paymentIds);
    const dict = getBackendTranslations(locale);
    const sections = entries.map((entry) => this.renderReceiptBodyHtml(entry, locale)).join('\n');
    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.receipt.subtitle)}</title>
  <style>${this.buildReceiptStyles()}</style>
</head>
<body>
${sections}
</body>
</html>`;

    const first = entries[0]!;
    const today = new Date().toISOString().slice(0, 10);
    const distinctBuildings = Array.from(
      new Set(entries.map((entry) => entry.buildingName.trim()).filter(Boolean)),
    );
    const buildingScope = distinctBuildings.length === 1 ? distinctBuildings[0]! : 'All-Buildings';
    const defaultFileName =
      entries.length === 1
        ? buildExportFileName(
            [
              'Receipt',
              first.entryNumber,
              first.tenantName,
              `Rm${first.roomNumber}`,
              first.paidAt.slice(0, 10),
              locale,
            ],
            '.pdf',
          )
        : buildExportFileName(
            ['Payment-Receipts', `${entries.length}-Receipts`, buildingScope, today, locale],
            '.pdf',
          );

    return {
      html,
      defaultFileName,
    };
  }

  private buildInvoiceNoticeStyles(): string {
    return `
    @page { size: A4 portrait; margin: 16mm 18mm; }
    * { box-sizing: border-box; }
    body { font-family: ${ETHIOPIC_FONT_STACK}; color: ${BRAND_THEME_COLORS.textHex}; font-size: 11.5px; line-height: 1.5; margin: 0; }
    .notice-page { page-break-after: always; }
    .notice-page:last-child { page-break-after: auto; }
    .letterhead { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${BRAND_THEME_COLORS.primaryHex}; padding-bottom: 12px; margin-bottom: 16px; }
    .org-name { margin: 0 0 2px 0; font-size: 18px; font-weight: 700; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .org-address { color: ${BRAND_THEME_COLORS.mutedTextHex}; font-size: 10.5px; }
    .doc-kind { margin-top: 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; color: ${BRAND_THEME_COLORS.secondaryHex}; }
    .doc-meta { text-align: right; font-size: 10.5px; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .doc-meta div { margin-bottom: 2px; }
    .doc-meta strong { color: ${BRAND_THEME_COLORS.textHex}; }
    .badge { display: inline-block; margin-top: 4px; padding: 3px 8px; border-radius: 4px; font-weight: 700; font-size: 10.5px; border: 1px solid ${BRAND_THEME_COLORS.primaryHex}; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .badge.paid { border-color: #15803d; color: #15803d; background: #f0fdf4; }
    .addressee { margin-bottom: 14px; }
    .to-name { font-size: 13px; font-weight: 700; text-decoration: underline; color: ${BRAND_THEME_COLORS.textHex}; }
    .to-sub { font-size: 10.5px; color: ${BRAND_THEME_COLORS.mutedTextHex}; margin-top: 2px; }
    .subject-line { margin: 10px 0 12px 0; padding: 7px 10px; background: #f8fafc; border-left: 3px solid ${BRAND_THEME_COLORS.primaryHex}; font-weight: 700; font-size: 11.5px; }
    .salutation { font-weight: 600; margin-bottom: 8px; }
    .notice-body { margin: 0 0 10px 0; text-align: justify; }
    .details-lead { margin: 0 0 8px 0; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; margin-bottom: 16px; }
    th { background: ${BRAND_THEME_COLORS.primaryHex}; color: ${BRAND_THEME_COLORS.whiteHex}; text-align: left; padding: 7px 8px; font-size: 10px; text-transform: uppercase; border: 1px solid ${BRAND_THEME_COLORS.primaryHex}; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    td { padding: 7px 8px; border: 1px solid ${BRAND_THEME_COLORS.borderHex}; vertical-align: top; }
    .num-col { width: 32px; text-align: center; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .line-title { font-weight: 600; }
    .line-sub { font-size: 10px; color: ${BRAND_THEME_COLORS.mutedTextHex}; margin-top: 1px; }
    .row-total { font-weight: 600; }
    .summary-label { text-align: right; color: ${BRAND_THEME_COLORS.mutedTextHex}; font-weight: 600; background: #f8fafc; }
    tfoot tr.subtotal-summary td { background: #f1f5f9; font-weight: 700; border-top: 2px solid ${BRAND_THEME_COLORS.primaryHex}; }
    .total-row td { font-size: 12.5px; font-weight: 700; color: ${BRAND_THEME_COLORS.primaryHex}; background: #f8fafc; }
    .balance-row td { font-size: 12px; font-weight: 700; color: ${BRAND_THEME_COLORS.secondaryHex}; }
    .payment-section { margin-top: 12px; margin-bottom: 16px; border: 1px solid ${BRAND_THEME_COLORS.borderHex}; border-radius: 6px; padding: 11px 14px; background: #f8fafc; break-inside: avoid; page-break-inside: avoid; }
    .payment-section-title { margin: 0 0 8px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .payment-block + .payment-block { margin-top: 10px; padding-top: 10px; border-top: 1px dashed ${BRAND_THEME_COLORS.borderHex}; }
    .payment-table { width: 100%; border-collapse: collapse; margin: 0; }
    .payment-table td { border: none; border-bottom: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; padding: 4px 6px; font-size: 11px; }
    .payment-table tr:last-child td { border-bottom: none; }
    .payment-table td.pay-label { width: 34%; font-weight: 600; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .payment-table td.pay-val { color: ${BRAND_THEME_COLORS.textHex}; font-variant-numeric: tabular-nums; }
    .payment-table td.pay-amount { font-weight: 700; color: #15803d; font-variant-numeric: tabular-nums; }
    .payment-recorded-by { margin-top: 6px; font-size: 9.5px; color: ${BRAND_THEME_COLORS.subtleTextHex}; }
    .closing { margin-top: 14px; break-inside: avoid; page-break-inside: avoid; }
    .closing p { margin: 0 0 10px 0; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 26px; }
    .sig-box { border-top: 1px solid ${BRAND_THEME_COLORS.mutedTextHex}; padding-top: 5px; font-size: 10px; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .footer { margin-top: 22px; font-size: 9.5px; color: ${BRAND_THEME_COLORS.subtleTextHex}; display: flex; justify-content: space-between; border-top: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; padding-top: 8px; }
    `;
  }

  private renderInvoicePaymentSectionHtml(
    activePayments: PaymentEntryRecord[],
    locale: AppLanguage,
  ): string {
    if (activePayments.length === 0) {
      return '';
    }
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const formatDualShort = (iso: string): string => {
      const dual = formatDualCalendarDate(iso, locale);
      return dual.ec ? `${dual.gc} (${dual.ec})` : iso.slice(0, 10);
    };

    const blocks = activePayments
      .map((payment) => {
        const methodLabel = dict.statusMap[payment.paymentMethod] ?? payment.paymentMethod;
        const paidDateText = formatDualShort(payment.paidAt);
        const showDepositDate =
          Boolean(payment.depositDate) &&
          (payment.paymentMethod === 'CHECK' ||
            payment.depositDate!.slice(0, 10) !== payment.paidAt.slice(0, 10));
        const depositDateText = showDepositDate ? formatDualShort(payment.depositDate!) : null;
        const recordedUser = payment.recordedByUsername ?? dict.receipt.systemUser;

        const rows = [
          `<tr><td class="pay-label">${escapeHtml(dict.invoice.receiptEntryNumber)}</td><td class="pay-val"><strong>${escapeHtml(payment.entryNumber)}</strong></td></tr>`,
          `<tr><td class="pay-label">${escapeHtml(dict.invoice.paidDate)}</td><td class="pay-val">${escapeHtml(paidDateText)}</td></tr>`,
          `<tr><td class="pay-label">${escapeHtml(dict.receipt.paymentMethod)}</td><td class="pay-val">${escapeHtml(methodLabel)}</td></tr>`,
          payment.bankName
            ? `<tr><td class="pay-label">${escapeHtml(dict.receipt.bank)}</td><td class="pay-val">${escapeHtml(payment.bankName)}</td></tr>`
            : '',
          payment.chequeNumber
            ? `<tr><td class="pay-label">${escapeHtml(dict.receipt.chequeNumber)}</td><td class="pay-val">${escapeHtml(payment.chequeNumber)}</td></tr>`
            : '',
          payment.referenceNumber
            ? `<tr><td class="pay-label">${escapeHtml(dict.receipt.referenceNumber)}</td><td class="pay-val">${escapeHtml(payment.referenceNumber)}</td></tr>`
            : '',
          depositDateText
            ? `<tr><td class="pay-label">${escapeHtml(dict.receipt.depositDate)}</td><td class="pay-val">${escapeHtml(depositDateText)}</td></tr>`
            : '',
          `<tr><td class="pay-label">${escapeHtml(dict.receipt.amount)}</td><td class="pay-amount">${escapeHtml(formatCents(payment.amountCents, 'ETB', intlLocale))}</td></tr>`,
          payment.reason
            ? `<tr><td class="pay-label">${escapeHtml(dict.receipt.notesReason)}</td><td class="pay-val">${escapeHtml(payment.reason)}</td></tr>`
            : '',
        ]
          .filter(Boolean)
          .join('');

        return `<div class="payment-block"><table class="payment-table">${rows}</table><div class="payment-recorded-by">${escapeHtml(dict.receipt.recordedBy(recordedUser))}</div></div>`;
      })
      .join('');

    return `<div class="payment-section">
  <h3 class="payment-section-title">${escapeHtml(dict.invoice.paymentDetailsTitle)}</h3>
  ${blocks}
</div>`;
  }

  private renderInvoiceNoticeBodyHtml(
    charge: RentChargeRecord,
    buildingAddress: string,
    locale: AppLanguage,
  ): string {
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const statusLabel = dict.invoice.chargeStatuses[charge.status] ?? charge.status;
    const isPaid = charge.status === 'PAID';

    const formatDualShort = (iso: string): string => {
      const dual = formatDualCalendarDate(iso, locale);
      return dual.ec ? `${dual.gc} (${dual.ec})` : iso.slice(0, 10);
    };

    const issueDateText = formatDualShort(new Date().toISOString());
    const dueDateText = formatDualShort(charge.dueDate);
    const periodFromIso = charge.periodStartDate?.slice(0, 10) ?? null;
    const periodToIso = charge.periodEndDate?.slice(0, 10) ?? null;
    const periodRangeText =
      periodFromIso && periodToIso
        ? dict.invoice.periodFromTo(periodFromIso, periodToIso)
        : charge.periodMonth;
    const periodBadgeText =
      periodFromIso && periodToIso
        ? `${periodFromIso} → ${periodToIso}${charge.cycleMonths > 1 ? ` (${charge.cycleMonths} mo)` : ''}`
        : charge.periodMonth;

    const lines =
      charge.lineItems.length > 0
        ? charge.lineItems
        : [
            {
              id: 'legacy-base',
              chargeId: charge.id,
              leaseUtilityConfigId: null,
              lineType: 'BASE_RENT' as const,
              label: dict.invoice.baseRent,
              quantity: null,
              amountCents: charge.baseRentCents,
              previousReading: null,
              currentReading: null,
              unitRateCents: null,
              notes: null,
              createdAt: charge.createdAt,
              updatedAt: charge.createdAt,
            },
          ];

    let vatAssigned = false;
    const rowsHtml = lines
      .map((line, idx) => {
        const typeLabel = dict.invoice.lineTypes[line.lineType] ?? line.lineType;
        const meterInfo = formatChargeLineMeterInfo(line, charge.cycleMonths, intlLocale);

        const isBaseRentRow = line.lineType === 'BASE_RENT';
        const rowVatCents = isBaseRentRow && !vatAssigned ? charge.vatCents : 0;
        if (isBaseRentRow && !vatAssigned) {
          vatAssigned = true;
        }
        const rowTotalCents = line.amountCents + rowVatCents;
        const subText = isBaseRentRow ? periodRangeText : typeLabel;

        return `<tr>
          <td class="num-col">${idx + 1}</td>
          <td>
            <div class="line-title">${escapeHtml(line.label)}</div>
            <div class="line-sub">${escapeHtml(subText)}</div>
          </td>
          <td>${escapeHtml(meterInfo)}</td>
          <td class="num">${escapeHtml(formatCents(line.amountCents, 'ETB', intlLocale))}</td>
          <td class="num">${escapeHtml(formatCents(rowVatCents, 'ETB', intlLocale))}</td>
          <td class="num row-total">${escapeHtml(formatCents(rowTotalCents, 'ETB', intlLocale))}</td>
        </tr>`;
      })
      .join('\n');

    const subTotalSumCents = lines.reduce((sum, l) => sum + l.amountCents, 0);
    const grossTotalCents = subTotalSumCents + charge.vatCents;

    const withholdingRowHtml =
      charge.withholdingRateBps > 0
        ? `<tr>
            <td colspan="3" class="summary-label">${escapeHtml(
              dict.invoice.withholdingLabel(formatBpsPercent(charge.withholdingRateBps)),
            )}</td>
            <td class="num">—</td>
            <td class="num">—</td>
            <td class="num">- ${escapeHtml(
              formatCents(charge.withholdingCents, 'ETB', intlLocale),
            )}</td>
          </tr>
          <tr class="total-row">
            <td colspan="5" class="summary-label">${escapeHtml(dict.invoice.totalPayable)}</td>
            <td class="num">${escapeHtml(formatCents(charge.amountCents, 'ETB', intlLocale))}</td>
          </tr>`
        : '';

    const recipientNameDisplay =
      charge.tenantBrandName && charge.tenantBrandName !== charge.tenantName
        ? `${charge.tenantName} — ${charge.tenantBrandName}`
        : charge.tenantName;

    const letterSubject = isPaid
      ? dict.invoice.subjectPaid(charge.roomNumber, periodRangeText)
      : dict.invoice.subjectOpen(charge.roomNumber, periodRangeText);

    const letterBody = isPaid
      ? dict.invoice.noticeBodyPaid({
          buildingName: charge.buildingName,
          roomNumber: charge.roomNumber,
          periodRange: periodRangeText,
        })
      : dict.invoice.noticeBodyOpen({
          buildingName: charge.buildingName,
          roomNumber: charge.roomNumber,
          periodRange: periodRangeText,
          dueDate: dueDateText,
        });

    const activePayments = (charge.payments ?? []).filter(
      (entry) => entry.entryType === 'PAYMENT' && !entry.isReversed,
    );
    const paymentSectionHtml = this.renderInvoicePaymentSectionHtml(activePayments, locale);

    return `<section class="notice-page">
  <div class="letterhead">
    <div>
      <h1 class="org-name">${escapeHtml(charge.buildingName)}</h1>
      ${buildingAddress ? `<div class="org-address">${escapeHtml(buildingAddress)}</div>` : ''}
      <div class="doc-kind">${escapeHtml(isPaid ? dict.invoice.paidLetterTitle : dict.invoice.letterTitle)}</div>
    </div>
    <div class="doc-meta">
      <div><strong>${escapeHtml(dict.invoice.dateLabel)}:</strong> ${escapeHtml(issueDateText)}</div>
      <div><strong>${escapeHtml(dict.invoice.refLabel)}:</strong> ${escapeHtml(charge.leaseNumber)}</div>
      <div><strong>${escapeHtml(dict.invoice.dueDate)}:</strong> ${escapeHtml(dueDateText)}</div>
      <div class="badge${isPaid ? ' paid' : ''}">${escapeHtml(periodBadgeText)} · ${escapeHtml(statusLabel)}</div>
    </div>
  </div>

  <div class="addressee">
    <div class="to-name">${escapeHtml(dict.invoice.toLabel)}: ${escapeHtml(recipientNameDisplay)}</div>
    <div class="to-sub">
      ${escapeHtml(charge.buildingName)} — ${escapeHtml(dict.roomPrefix)} ${escapeHtml(charge.roomNumber)}${
        charge.tenantTinNumber
          ? ` · ${escapeHtml(dict.receipt.tin)}: ${escapeHtml(charge.tenantTinNumber)}`
          : ''
      }
    </div>
  </div>

  <div class="subject-line">${escapeHtml(dict.invoice.subjectLabel)}: ${escapeHtml(letterSubject)}</div>

  <div class="salutation">${escapeHtml(dict.invoice.salutation(charge.tenantName))}</div>
  <p class="notice-body">${escapeHtml(letterBody)}</p>
  <p class="details-lead">${escapeHtml(dict.invoice.detailsLead)}</p>

  <table>
    <thead>
      <tr>
        <th class="num-col">${escapeHtml(dict.invoice.colNo)}</th>
        <th>${escapeHtml(dict.invoice.colPaymentType)}</th>
        <th>${escapeHtml(dict.invoice.colQuantity)}</th>
        <th class="num">${escapeHtml(dict.invoice.colSubTotal)}</th>
        <th class="num">${escapeHtml(dict.invoice.colVat)}</th>
        <th class="num">${escapeHtml(dict.invoice.colTotal)}</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr class="subtotal-summary">
        <td colspan="3" class="summary-label">${escapeHtml(
          charge.withholdingRateBps > 0 ? dict.invoice.grossTotal : dict.totalLabel,
        )}</td>
        <td class="num">${escapeHtml(formatCents(subTotalSumCents, 'ETB', intlLocale))}</td>
        <td class="num">${escapeHtml(formatCents(charge.vatCents, 'ETB', intlLocale))}</td>
        <td class="num">${escapeHtml(formatCents(grossTotalCents, 'ETB', intlLocale))}</td>
      </tr>
      ${withholdingRowHtml}
      <tr>
        <td colspan="5" class="summary-label">${escapeHtml(dict.invoice.paidToDate)}</td>
        <td class="num">${escapeHtml(formatCents(charge.paidCents, 'ETB', intlLocale))}</td>
      </tr>
      <tr class="balance-row">
        <td colspan="5" class="summary-label">${escapeHtml(dict.invoice.outstandingBalance)}</td>
        <td class="num">${escapeHtml(formatCents(charge.outstandingCents, 'ETB', intlLocale))}</td>
      </tr>
    </tfoot>
  </table>

  ${paymentSectionHtml}

  <div class="closing">
    <p>${escapeHtml(isPaid ? dict.invoice.paidClosingNote : dict.invoice.closingNote)}</p>
    <p><strong>${escapeHtml(dict.invoice.sincerely)}</strong><br />${escapeHtml(dict.invoice.managementOffice(charge.buildingName))}</p>
    <div class="signatures">
      <div class="sig-box">${escapeHtml(dict.invoice.signatureLabel)}</div>
      <div class="sig-box">${escapeHtml(dict.invoice.receivedByLabel)}</div>
    </div>
  </div>

  <div class="footer">
    <span>${escapeHtml(dict.invoice.pageTitle(charge.leaseNumber, charge.periodMonth))}</span>
    <span>${escapeHtml(dict.printedOfflineFooter)}</span>
  </div>
</section>`;
  }

  async getInvoiceHtml(chargeId: string, locale: AppLanguage = 'en'): Promise<PdfTemplatePayload> {
    const [charge, metaRow] = await Promise.all([
      this.getFormattedCharge(chargeId),
      this.prisma.rentCharge.findUnique({
        where: { id: chargeId },
        select: {
          lease: {
            select: {
              room: {
                select: {
                  building: { select: { address: true } },
                },
              },
            },
          },
        },
      }),
    ]);
    const buildingAddress = metaRow?.lease.room.building.address ?? '';
    const dict = getBackendTranslations(locale);
    const bodyHtml = this.renderInvoiceNoticeBodyHtml(charge, buildingAddress, locale);
    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.invoice.pageTitle(charge.leaseNumber, charge.periodMonth))}</title>
  <style>${this.buildInvoiceNoticeStyles()}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

    return {
      html,
      defaultFileName: buildExportFileName(
        [
          charge.status === 'PAID' ? 'Paid-Invoice' : 'Rent-Notice',
          charge.tenantName,
          `Rm${charge.roomNumber}`,
          charge.periodMonth,
          locale,
        ],
        '.pdf',
      ),
    };
  }

  private async getOrderedChargeRows(chargeIds: string[]) {
    const uniqueIds = Array.from(new Set(chargeIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      throw new BadRequestException('At least one chargeId is required');
    }

    const rows = await this.prisma.rentCharge.findMany({
      where: { id: { in: uniqueIds } },
      include: {
        lease: {
          include: {
            tenant: {
              select: { fullName: true, brandName: true, tinNumber: true, phone: true },
            },
            room: {
              include: {
                building: { select: { name: true, address: true } },
              },
            },
          },
        },
        payments: {
          include: this.paymentEntryInclude,
          orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        },
        lineItems: { orderBy: { createdAt: 'asc' } },
      },
    });

    const rowMap = new Map(rows.map((r) => [r.id, r]));
    const orderedRows = uniqueIds
      .map((id) => rowMap.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    if (orderedRows.length === 0) {
      throw new NotFoundException('No matching invoices found');
    }

    return orderedRows;
  }

  async getBatchInvoiceItems(
    chargeIds: string[],
    locale: AppLanguage = 'en',
  ): Promise<BatchPdfPayloadsResult> {
    const orderedRows = await this.getOrderedChargeRows(chargeIds);
    const dict = getBackendTranslations(locale);
    const styles = this.buildInvoiceNoticeStyles();

    return {
      items: orderedRows.map((row) => {
        const charge = this.toDetailedRentChargeRecord(row);
        const bodyHtml = this.renderInvoiceNoticeBodyHtml(
          charge,
          row.lease.room.building.address ?? '',
          locale,
        );
        const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.invoice.pageTitle(charge.leaseNumber, charge.periodMonth))}</title>
  <style>${styles}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

        return {
          html,
          defaultFileName: buildExportFileName(
            [
              charge.status === 'PAID' ? 'Paid-Invoice' : 'Rent-Notice',
              charge.tenantName,
              `Rm${charge.roomNumber}`,
              charge.periodMonth,
              locale,
            ],
            '.pdf',
          ),
        };
      }),
    };
  }

  async getBatchInvoicesHtml(
    chargeIds: string[],
    locale: AppLanguage = 'en',
    context?: BatchNoticeContext,
  ): Promise<PdfTemplatePayload> {
    const orderedRows = await this.getOrderedChargeRows(chargeIds);
    const dict = getBackendTranslations(locale);
    const sections = orderedRows
      .map((row) =>
        this.renderInvoiceNoticeBodyHtml(
          this.toDetailedRentChargeRecord(row),
          row.lease.room.building.address ?? '',
          locale,
        ),
      )
      .join('\n');

    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.invoice.letterTitle)}</title>
  <style>${this.buildInvoiceNoticeStyles()}</style>
</head>
<body>
${sections}
</body>
</html>`;

    const contextLabelMap: Record<BatchNoticeContext, string> = {
      'due-soon': 'Due-Soon',
      overdue: 'Overdue',
      'due-today': 'Due-Today',
      upcoming: 'Upcoming',
      selected: 'Selected',
    };
    const contextLabel = context ? contextLabelMap[context] : 'Selected';
    const today = new Date().toISOString().slice(0, 10);
    const distinctBuildings = Array.from(
      new Set(orderedRows.map((row) => row.lease.room.building.name.trim()).filter(Boolean)),
    );
    const buildingScope = distinctBuildings.length === 1 ? distinctBuildings[0]! : 'All-Buildings';
    const firstRow = orderedRows[0]!;

    const defaultFileName =
      orderedRows.length === 1
        ? buildExportFileName(
            [
              'Payment-Notices',
              contextLabel,
              firstRow.lease.tenant.fullName,
              `Rm${firstRow.lease.room.roomNumber}`,
              today,
              locale,
            ],
            '.pdf',
          )
        : buildExportFileName(
            [
              'Payment-Notices',
              contextLabel,
              `${orderedRows.length}-Notices`,
              buildingScope,
              today,
              locale,
            ],
            '.pdf',
          );

    return {
      html,
      defaultFileName,
    };
  }

  async listExpenses(query: ExpensesQuery): Promise<ExpenseListResult> {
    const conditions: Prisma.ExpenseWhereInput[] = [];
    if (query.buildingId) {
      conditions.push({ buildingId: query.buildingId });
    }
    if (query.category) {
      conditions.push({ category: query.category });
    }
    if (query.status === 'active') {
      conditions.push({ isVoided: false });
    } else if (query.status === 'voided') {
      conditions.push({ isVoided: true });
    }

    const dateFrom = parseOptionalDateBound(query.dateFrom, false, 'dateFrom');
    const dateTo = parseOptionalDateBound(query.dateTo, true, 'dateTo');
    if (dateFrom || dateTo) {
      conditions.push({
        expenseDate: {
          ...(dateFrom ? { gte: dateFrom } : {}),
          ...(dateTo ? { lte: dateTo } : {}),
        },
      });
    }

    if (query.search) {
      conditions.push({
        OR: [
          { expenseNumber: { contains: query.search } },
          { title: { contains: query.search } },
          { category: { contains: query.search } },
          { vendor: { contains: query.search } },
          { receiptRef: { contains: query.search } },
        ],
      });
    }

    const where: Prisma.ExpenseWhereInput = conditions.length > 0 ? { AND: conditions } : {};
    const sortBy = query.sortBy ?? 'expenseDateDesc';
    const orderBy: Prisma.ExpenseOrderByWithRelationInput[] =
      sortBy === 'expenseDateAsc'
        ? [{ expenseDate: 'asc' }, { createdAt: 'asc' }]
        : sortBy === 'amountDesc'
          ? [{ amountCents: 'desc' }, { expenseDate: 'desc' }]
          : [{ expenseDate: 'desc' }, { createdAt: 'desc' }];

    const skip = (query.page - 1) * query.pageSize;
    const [rows, summaryRows] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        include: {
          building: { select: { name: true } },
          recordedBy: { select: { username: true } },
        },
        orderBy,
        skip,
        take: query.pageSize,
      }),
      this.prisma.expense.findMany({
        where,
        select: { isVoided: true, amountCents: true },
      }),
    ]);

    let activeCount = 0;
    let voidedCount = 0;
    let totalActiveAmountCents = 0;
    for (const row of summaryRows) {
      if (row.isVoided) {
        voidedCount += 1;
      } else {
        activeCount += 1;
        totalActiveAmountCents += row.amountCents;
      }
    }

    return {
      items: rows.map((e) => ({
        id: e.id,
        expenseNumber: e.expenseNumber,
        buildingId: e.buildingId,
        buildingName: e.building?.name ?? null,
        title: e.title,
        category: e.category,
        amountCents: e.amountCents,
        expenseDate: e.expenseDate.toISOString(),
        vendor: e.vendor,
        receiptRef: e.receiptRef,
        notes: e.notes,
        isVoided: e.isVoided,
        voidReason: e.voidReason,
        voidedAt: e.voidedAt?.toISOString() ?? null,
        recordedByUsername: e.recordedBy?.username ?? null,
        createdAt: e.createdAt.toISOString(),
      })),
      total: summaryRows.length,
      page: query.page,
      pageSize: query.pageSize,
      summary: {
        totalActiveAmountCents,
        activeCount,
        voidedCount,
      },
    };
  }

  async createExpense(input: CreateExpenseInput, actorId: string): Promise<ExpenseRecord> {
    if (input.buildingId) {
      const building = await this.prisma.building.findFirst({
        where: { id: input.buildingId, deletedAt: null },
      });
      if (!building) {
        throw new NotFoundException('Building not found');
      }
    }

    const expenseDate = new Date(input.expenseDate);
    if (Number.isNaN(expenseDate.getTime())) {
      throw new BadRequestException('Invalid expense date');
    }

    const expenseNumber = generateEntryCode('EXP');
    const amountCents = toCents(input.amount);

    const created = await this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          expenseNumber,
          buildingId: input.buildingId || null,
          title: input.title,
          category: input.category,
          amountCents,
          expenseDate,
          vendor: input.vendor ?? null,
          receiptRef: input.receiptRef ?? null,
          notes: input.notes ?? null,
          recordedByUserId: actorId,
        },
        include: {
          building: { select: { name: true } },
          recordedBy: { select: { username: true } },
        },
      });

      await this.auditService.record(
        {
          action: 'EXPENSE_CREATE',
          entityType: 'Expense',
          entityId: expense.id,
          performedByUserId: actorId,
          metadata: {
            expenseNumber,
            title: expense.title,
            category: expense.category,
            amountCents,
          },
        },
        tx,
      );

      return expense;
    });

    return {
      id: created.id,
      expenseNumber: created.expenseNumber,
      buildingId: created.buildingId,
      buildingName: created.building?.name ?? null,
      title: created.title,
      category: created.category,
      amountCents: created.amountCents,
      expenseDate: created.expenseDate.toISOString(),
      vendor: created.vendor,
      receiptRef: created.receiptRef,
      notes: created.notes,
      isVoided: created.isVoided,
      voidReason: created.voidReason,
      voidedAt: created.voidedAt?.toISOString() ?? null,
      recordedByUsername: created.recordedBy?.username ?? null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async voidExpense(id: string, input: VoidExpenseInput, actorId: string): Promise<ExpenseRecord> {
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Expense not found');
    }
    if (existing.isVoided) {
      throw new ConflictException('Expense is already voided');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.update({
        where: { id },
        data: {
          isVoided: true,
          voidReason: input.reason,
          voidedAt: new Date(),
        },
        include: {
          building: { select: { name: true } },
          recordedBy: { select: { username: true } },
        },
      });

      await this.auditService.record(
        {
          action: 'EXPENSE_VOID',
          entityType: 'Expense',
          entityId: id,
          performedByUserId: actorId,
          metadata: { expenseNumber: expense.expenseNumber, reason: input.reason },
        },
        tx,
      );

      return expense;
    });

    return {
      id: updated.id,
      expenseNumber: updated.expenseNumber,
      buildingId: updated.buildingId,
      buildingName: updated.building?.name ?? null,
      title: updated.title,
      category: updated.category,
      amountCents: updated.amountCents,
      expenseDate: updated.expenseDate.toISOString(),
      vendor: updated.vendor,
      receiptRef: updated.receiptRef,
      notes: updated.notes,
      isVoided: updated.isVoided,
      voidReason: updated.voidReason,
      voidedAt: updated.voidedAt?.toISOString() ?? null,
      recordedByUsername: updated.recordedBy?.username ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }
}
