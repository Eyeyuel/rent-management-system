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
  ChargeLineItemRecord,
  ExpenseRecord,
  FinanceOverview,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
  UpcomingPaymentReminderRecord,
} from '@rent/shared-types';
import { formatCents, formatDualCalendarDate, toCents } from '@rent/shared-utils';
import type {
  CreateAdjustmentInput,
  CreateChargeLineItemInput,
  CreateExpenseInput,
  LedgerQuery,
  PaginationQuery,
  RecordPaymentInput,
  ReversePaymentInput,
  VoidExpenseInput,
} from '@rent/shared-validation';
import {
  ETHIOPIC_FONT_STACK,
  getBackendTranslations,
  getIntlLocale,
} from '../../common/i18n/backend-i18n.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { getEndOfUtcDay } from '../leases/lease-charges.helper.js';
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
      tenant: { fullName: string; brandName: string | null; tinNumber: string | null };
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

  private async getFormattedCharge(chargeId: string): Promise<RentChargeRecord> {
    const row = await this.prisma.rentCharge.findUnique({
      where: { id: chargeId },
      include: {
        lease: {
          include: {
            tenant: { select: { fullName: true, brandName: true, tinNumber: true } },
            room: { include: { building: { select: { name: true } } } },
          },
        },
        payments: { select: { amountCents: true } },
        lineItems: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!row) {
      throw new NotFoundException('Rent charge not found');
    }
    return this.toRentChargeRecord(row);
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
        where: leaseFilter,
        _sum: { amountCents: true },
      }),
      this.prisma.expense.aggregate({
        where: expenseFilter,
        _sum: { amountCents: true },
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

    return {
      totalBilledCents,
      totalCollectedCents,
      totalOutstandingCents,
      totalExpensesCents,
      netOperatingCents: totalCollectedCents - totalExpensesCents,
      openChargeCount,
      scheduledFutureCents,
      scheduledChargeCount,
    };
  }

  async listCharges(query: LedgerQuery): Promise<PaginatedResult<RentChargeRecord>> {
    const where: {
      leaseId?: string;
      lease?: { room: { buildingId: string } };
      OR?: Array<Record<string, unknown>>;
    } = {};

    if (query.leaseId) {
      where.leaseId = query.leaseId;
    }
    if (query.buildingId) {
      where.lease = { room: { buildingId: query.buildingId } };
    }
    if (query.search) {
      where.OR = [
        { periodMonth: { contains: query.search } },
        { lease: { leaseNumber: { contains: query.search } } },
        { lease: { tenant: { fullName: { contains: query.search } } } },
        { lease: { room: { roomNumber: { contains: query.search } } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.rentCharge.findMany({
        where,
        include: {
          lease: {
            include: {
              tenant: { select: { fullName: true, brandName: true, tinNumber: true } },
              room: { include: { building: { select: { name: true } } } },
            },
          },
          payments: { select: { amountCents: true } },
          lineItems: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: [{ dueDate: 'asc' }, { periodMonth: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.rentCharge.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toRentChargeRecord(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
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
    if (existing.status === 'VOID') {
      throw new BadRequestException('Cannot add line items to a voided charge');
    }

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
    if (lineItem.charge.status === 'VOID') {
      throw new BadRequestException('Cannot modify a voided charge');
    }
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

  private async getFormattedEntry(id: string): Promise<PaymentEntryRecord> {
    const entry = await this.prisma.paymentEntry.findUniqueOrThrow({
      where: { id },
      include: {
        lease: {
          include: {
            tenant: { select: { fullName: true, brandName: true, tinNumber: true } },
            room: { include: { building: { select: { name: true } } } },
          },
        },
        charge: { select: { periodMonth: true } },
        relatedEntry: { select: { entryNumber: true } },
        reversals: { select: { id: true } },
        recordedBy: { select: { username: true } },
      },
    });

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
      createdAt: entry.createdAt.toISOString(),
    };
  }

  async listPayments(query: LedgerQuery): Promise<PaginatedResult<PaymentEntryRecord>> {
    const where: {
      leaseId?: string;
      lease?: { room: { buildingId: string } };
      OR?: Array<Record<string, unknown>>;
    } = {};

    if (query.leaseId) {
      where.leaseId = query.leaseId;
    }
    if (query.buildingId) {
      where.lease = { room: { buildingId: query.buildingId } };
    }
    if (query.search) {
      where.OR = [
        { entryNumber: { contains: query.search } },
        { bankName: { contains: query.search } },
        { chequeNumber: { contains: query.search } },
        { referenceNumber: { contains: query.search } },
        { lease: { leaseNumber: { contains: query.search } } },
        { lease: { tenant: { fullName: { contains: query.search } } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.paymentEntry.findMany({
        where,
        include: {
          lease: {
            include: {
              tenant: { select: { fullName: true, brandName: true, tinNumber: true } },
              room: { include: { building: { select: { name: true } } } },
            },
          },
          charge: { select: { periodMonth: true } },
          relatedEntry: { select: { entryNumber: true } },
          reversals: { select: { id: true } },
          recordedBy: { select: { username: true } },
        },
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.paymentEntry.count({ where }),
    ]);

    return {
      items: rows.map((entry) => ({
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
        createdAt: entry.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async recordPayment(input: RecordPaymentInput, actorId: string): Promise<PaymentEntryRecord> {
    const lease = await this.prisma.lease.findFirst({
      where: { id: input.leaseId, deletedAt: null },
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }

    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) {
      throw new BadRequestException('Invalid payment date');
    }

    let depositDate: Date | null = null;
    if (input.depositDate) {
      depositDate = new Date(input.depositDate);
      if (Number.isNaN(depositDate.getTime())) {
        throw new BadRequestException('Invalid deposit date');
      }
    }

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
    if (original.entryType !== 'PAYMENT') {
      throw new BadRequestException('Only PAYMENT entries can be reversed');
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

  async getReceiptHtml(entryId: string, locale: AppLanguage = 'en'): Promise<PdfTemplatePayload> {
    const entry = await this.getFormattedEntry(entryId);
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const entryTypeLabel = dict.statusMap[entry.entryType] ?? entry.entryType;
    const methodLabel = dict.statusMap[entry.paymentMethod] ?? entry.paymentMethod;
    const recordedUser = entry.recordedByUsername ?? dict.receipt.systemUser;
    const paidDual = formatDualCalendarDate(entry.paidAt, locale);
    const paidDateText = paidDual.ec
      ? `${paidDual.gc} (${paidDual.ec})`
      : entry.paidAt.slice(0, 10);
    const depositDual = entry.depositDate
      ? formatDualCalendarDate(entry.depositDate, locale)
      : null;
    const depositDateText = depositDual
      ? depositDual.ec
        ? `${depositDual.gc} (${depositDual.ec})`
        : entry.depositDate!.slice(0, 10)
      : null;
    const tenantDisplay =
      entry.tenantBrandName && entry.tenantBrandName !== entry.tenantName
        ? `${entry.tenantName} (${entry.tenantBrandName})`
        : entry.tenantName;

    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.receipt.pageTitle(entry.entryNumber))}</title>
  <style>
    @page { size: A5 landscape; margin: 14mm; }
    body { font-family: ${ETHIOPIC_FONT_STACK}; color: ${BRAND_THEME_COLORS.textHex}; font-size: 12px; margin: 0; }
    .box { border: 2px solid ${BRAND_THEME_COLORS.primaryHex}; border-radius: 8px; padding: 18px 22px; }
    .top { display: flex; justify-content: space-between; border-bottom: 1px solid ${BRAND_THEME_COLORS.borderHex}; padding-bottom: 10px; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 18px; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .badge { font-weight: 700; color: ${BRAND_THEME_COLORS.primaryHex}; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    td { padding: 6px 4px; border-bottom: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; }
    .label { width: 35%; font-weight: 600; color: ${BRAND_THEME_COLORS.mutedTextHex}; }
    .amount { font-size: 18px; font-weight: 700; color: ${BRAND_THEME_COLORS.secondaryHex}; }
    .footer { margin-top: 18px; font-size: 10px; color: ${BRAND_THEME_COLORS.subtleTextHex}; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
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
</body>
</html>`;

    return {
      html,
      defaultFileName: `receipt-${entry.entryNumber}.pdf`,
    };
  }

  async getInvoiceHtml(chargeId: string, locale: AppLanguage = 'en'): Promise<PdfTemplatePayload> {
    const charge = await this.getFormattedCharge(chargeId);
    const dict = getBackendTranslations(locale);
    const intlLocale = getIntlLocale(locale);
    const statusLabel = dict.invoice.chargeStatuses[charge.status] ?? charge.status;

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

    const rowsHtml = lines
      .map((line) => {
        const typeLabel = dict.invoice.lineTypes[line.lineType] ?? line.lineType;
        const meterInfo =
          line.quantity !== null && line.unitRateCents !== null
            ? line.lineType === 'BASE_RENT' || line.notes?.includes('months')
              ? `${line.quantity} mo × ${formatCents(line.unitRateCents, 'ETB', intlLocale)}`
              : `${line.quantity} m² × ${formatCents(line.unitRateCents, 'ETB', intlLocale)}`
            : line.previousReading !== null && line.currentReading !== null
              ? `${line.previousReading} → ${line.currentReading}${
                  line.unitRateCents !== null
                    ? ` @ ${formatCents(line.unitRateCents, 'ETB', intlLocale)}`
                    : ''
                }`
              : '—';
        return `<tr>
          <td>${escapeHtml(line.label)}</td>
          <td>${escapeHtml(typeLabel)}</td>
          <td>${escapeHtml(meterInfo)}</td>
          <td class="num">${escapeHtml(formatCents(line.amountCents, 'ETB', intlLocale))}</td>
        </tr>`;
      })
      .join('\n');

    const vatRowHtml =
      charge.vatRateBps > 0
        ? `<tr>
            <td colspan="3" class="summary-label">${escapeHtml(
              dict.invoice.vatLabel(formatBpsPercent(charge.vatRateBps)),
            )}</td>
            <td class="num">+ ${escapeHtml(formatCents(charge.vatCents, 'ETB', intlLocale))}</td>
          </tr>`
        : '';

    const withholdingRowHtml =
      charge.withholdingRateBps > 0
        ? `<tr>
            <td colspan="3" class="summary-label">${escapeHtml(
              dict.invoice.withholdingLabel(formatBpsPercent(charge.withholdingRateBps)),
            )}</td>
            <td class="num">- ${escapeHtml(
              formatCents(charge.withholdingCents, 'ETB', intlLocale),
            )}</td>
          </tr>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(dict.invoice.pageTitle(charge.leaseNumber, charge.periodMonth))}</title>
  <style>
    @page { size: A4 portrait; margin: 16mm; }
    body { font-family: ${ETHIOPIC_FONT_STACK}; color: ${BRAND_THEME_COLORS.textHex}; font-size: 12px; margin: 0; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${BRAND_THEME_COLORS.primaryHex}; padding-bottom: 12px; margin-bottom: 18px; }
    h1 { margin: 0 0 4px 0; font-size: 20px; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .subtitle { color: ${BRAND_THEME_COLORS.mutedTextHex}; font-size: 12px; }
    .badge { padding: 4px 10px; border-radius: 4px; font-weight: 700; font-size: 12px; border: 1px solid ${BRAND_THEME_COLORS.primaryHex}; color: ${BRAND_THEME_COLORS.primaryHex}; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; margin-bottom: 18px; padding: 12px; background: #f8fafc; border-radius: 6px; border: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; }
    .meta-item { font-size: 12px; }
    .meta-label { font-weight: 600; color: ${BRAND_THEME_COLORS.mutedTextHex}; margin-right: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { text-align: left; padding: 8px; border-bottom: 2px solid ${BRAND_THEME_COLORS.borderHex}; color: ${BRAND_THEME_COLORS.mutedTextHex}; font-size: 11px; text-transform: uppercase; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td { padding: 8px; border-bottom: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; }
    .summary-label { text-align: right; color: ${BRAND_THEME_COLORS.mutedTextHex}; font-weight: 600; }
    .total-row td { font-size: 15px; font-weight: 700; color: ${BRAND_THEME_COLORS.primaryHex}; border-top: 2px solid ${BRAND_THEME_COLORS.primaryHex}; border-bottom: none; padding-top: 10px; }
    .balance-row td { font-size: 14px; font-weight: 700; color: ${BRAND_THEME_COLORS.secondaryHex}; border-bottom: none; }
    .footer { margin-top: 28px; font-size: 10px; color: ${BRAND_THEME_COLORS.subtleTextHex}; display: flex; justify-content: space-between; border-top: 1px solid ${BRAND_THEME_COLORS.borderLightHex}; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(dict.appName)}</h1>
      <div class="subtitle">${escapeHtml(dict.invoice.subtitle)}</div>
    </div>
    <div class="badge">${escapeHtml(
      charge.periodStartDate && charge.periodEndDate
        ? `${charge.periodStartDate.slice(0, 10)} → ${charge.periodEndDate.slice(0, 10)} (${charge.cycleMonths} mo)`
        : charge.periodMonth,
    )} · ${escapeHtml(statusLabel)}</div>
  </div>

  <div class="meta-grid">
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.receipt.tenant)}:</span>${escapeHtml(charge.tenantName)}${charge.tenantTinNumber ? ` (${escapeHtml(dict.receipt.tin)}: ${escapeHtml(charge.tenantTinNumber)})` : ''}</div>
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.receipt.leaseRef)}:</span>${escapeHtml(charge.leaseNumber)}</div>
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.receipt.propertyRoom)}:</span>${escapeHtml(charge.buildingName)} — ${escapeHtml(dict.roomPrefix)} ${escapeHtml(charge.roomNumber)}</div>
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.invoice.dueDate)}:</span>${escapeHtml(charge.dueDate.slice(0, 10))}${charge.cycleMonths > 1 ? ` (${charge.cycleMonths} mo)` : ''}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th>${escapeHtml(dict.invoice.lineDescription)}</th>
        <th>${escapeHtml(dict.invoice.lineCategory)}</th>
        <th>${escapeHtml(dict.invoice.lineMeter)}</th>
        <th class="num">${escapeHtml(dict.invoice.lineAmount)}</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr>
        <td colspan="3" class="summary-label">${escapeHtml(dict.invoice.baseRent)}</td>
        <td class="num">${escapeHtml(formatCents(charge.baseRentCents, 'ETB', intlLocale))}</td>
      </tr>
      ${vatRowHtml}
      ${withholdingRowHtml}
      ${
        charge.utilitiesTotalCents > 0
          ? `<tr>
              <td colspan="3" class="summary-label">${escapeHtml(dict.invoice.utilitiesTotal)}</td>
              <td class="num">+ ${escapeHtml(formatCents(charge.utilitiesTotalCents, 'ETB', intlLocale))}</td>
            </tr>`
          : ''
      }
      <tr class="total-row">
        <td colspan="3" class="summary-label">${escapeHtml(dict.invoice.totalPayable)}</td>
        <td class="num">${escapeHtml(formatCents(charge.amountCents, 'ETB', intlLocale))}</td>
      </tr>
      <tr>
        <td colspan="3" class="summary-label">${escapeHtml(dict.invoice.paidToDate)}</td>
        <td class="num">${escapeHtml(formatCents(charge.paidCents, 'ETB', intlLocale))}</td>
      </tr>
      <tr class="balance-row">
        <td colspan="3" class="summary-label">${escapeHtml(dict.invoice.outstandingBalance)}</td>
        <td class="num">${escapeHtml(formatCents(charge.outstandingCents, 'ETB', intlLocale))}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    <span>${escapeHtml(dict.invoice.pageTitle(charge.leaseNumber, charge.periodMonth))}</span>
    <span>${escapeHtml(dict.printedOfflineFooter)}</span>
  </div>
</body>
</html>`;

    return {
      html,
      defaultFileName: `invoice-${charge.leaseNumber}-${charge.periodMonth}.pdf`,
    };
  }

  async listExpenses(query: PaginationQuery): Promise<PaginatedResult<ExpenseRecord>> {
    const where: { buildingId?: string; OR?: Array<Record<string, unknown>> } = {};
    if (query.buildingId) {
      where.buildingId = query.buildingId;
    }
    if (query.search) {
      where.OR = [
        { expenseNumber: { contains: query.search } },
        { title: { contains: query.search } },
        { category: { contains: query.search } },
        { vendor: { contains: query.search } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        include: {
          building: { select: { name: true } },
          recordedBy: { select: { username: true } },
        },
        orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.expense.count({ where }),
    ]);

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
      total,
      page: query.page,
      pageSize: query.pageSize,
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
