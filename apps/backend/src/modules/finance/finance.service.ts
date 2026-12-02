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
  ExpenseRecord,
  FinanceOverview,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
} from '@rent/shared-types';
import { formatCents, toCents } from '@rent/shared-utils';
import type {
  CreateAdjustmentInput,
  CreateExpenseInput,
  GenerateChargesInput,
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

function computeDueDateForPeriod(periodMonth: string, billingDay: number): Date {
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const maxDayInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(1, billingDay), maxDayInMonth);
  return new Date(Date.UTC(year, monthIndex, safeDay, 12, 0, 0));
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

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

    let nextStatus: 'OPEN' | 'PARTIAL' | 'PAID' = 'OPEN';
    if (netPaid >= charge.amountCents) {
      nextStatus = 'PAID';
    } else if (netPaid > 0) {
      nextStatus = 'PARTIAL';
    }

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

    const [chargesAgg, paymentsAgg, expensesAgg, openChargeCount] = await Promise.all([
      this.prisma.rentCharge.aggregate({
        where: { status: { not: 'VOID' }, ...leaseFilter },
        _sum: { amountCents: true },
      }),
      this.prisma.paymentEntry.aggregate({
        where: leaseFilter,
        _sum: { amountCents: true },
      }),
      this.prisma.expense.aggregate({
        where: expenseFilter,
        _sum: { amountCents: true },
      }),
      this.prisma.rentCharge.count({
        where: { status: { in: ['OPEN', 'PARTIAL'] }, ...leaseFilter },
      }),
    ]);

    const totalBilledCents = chargesAgg._sum.amountCents ?? 0;
    const totalCollectedCents = paymentsAgg._sum.amountCents ?? 0;
    const totalExpensesCents = expensesAgg._sum.amountCents ?? 0;

    return {
      totalBilledCents,
      totalCollectedCents,
      totalOutstandingCents: totalBilledCents - totalCollectedCents,
      totalExpensesCents,
      netOperatingCents: totalCollectedCents - totalExpensesCents,
      openChargeCount,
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
              tenant: { select: { fullName: true } },
              room: { include: { building: { select: { name: true } } } },
            },
          },
          payments: { select: { amountCents: true } },
        },
        orderBy: [{ periodMonth: 'desc' }, { dueDate: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.rentCharge.count({ where }),
    ]);

    return {
      items: rows.map((c) => {
        const paidCents = c.payments.reduce((sum, p) => sum + p.amountCents, 0);
        return {
          id: c.id,
          leaseId: c.leaseId,
          leaseNumber: c.lease.leaseNumber,
          roomNumber: c.lease.room.roomNumber,
          buildingName: c.lease.room.building.name,
          tenantName: c.lease.tenant.fullName,
          periodMonth: c.periodMonth,
          dueDate: c.dueDate.toISOString(),
          amountCents: c.amountCents,
          paidCents,
          outstandingCents: c.status === 'VOID' ? 0 : Math.max(0, c.amountCents - paidCents),
          status: c.status,
          notes: c.notes,
          createdAt: c.createdAt.toISOString(),
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async generateCharges(
    input: GenerateChargesInput,
    actorId: string,
  ): Promise<{ createdCount: number; skippedCount: number }> {
    const [yearStr, monthStr] = input.periodMonth.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    const periodStart = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
    const periodEnd = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59));

    const activeLeases = await this.prisma.lease.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        startDate: { lte: periodEnd },
        endDate: { gte: periodStart },
        ...(input.buildingId ? { room: { buildingId: input.buildingId } } : {}),
      },
      include: {
        charges: {
          where: { periodMonth: input.periodMonth },
          select: { id: true },
        },
      },
    });

    const result = await this.prisma.$transaction(async (tx) => {
      let createdCount = 0;
      let skippedCount = 0;

      for (const lease of activeLeases) {
        if (lease.charges.length > 0) {
          skippedCount += 1;
          continue;
        }

        await tx.rentCharge.create({
          data: {
            leaseId: lease.id,
            periodMonth: input.periodMonth,
            dueDate: computeDueDateForPeriod(input.periodMonth, lease.billingDay),
            amountCents: lease.monthlyRentCents,
            status: 'OPEN',
          },
        });
        createdCount += 1;
      }

      await this.auditService.record(
        {
          action: 'FINANCE_GENERATE_CHARGES',
          entityType: 'RentCharge',
          performedByUserId: actorId,
          metadata: {
            periodMonth: input.periodMonth,
            buildingId: input.buildingId ?? null,
            createdCount,
            skippedCount,
          },
        },
        tx,
      );

      return { createdCount, skippedCount };
    });

    return result;
  }

  private async getFormattedEntry(id: string): Promise<PaymentEntryRecord> {
    const entry = await this.prisma.paymentEntry.findUniqueOrThrow({
      where: { id },
      include: {
        lease: {
          include: {
            tenant: { select: { fullName: true } },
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
      chargeId: entry.chargeId,
      chargePeriodMonth: entry.charge?.periodMonth ?? null,
      relatedEntryId: entry.relatedEntryId,
      relatedEntryNumber: entry.relatedEntry?.entryNumber ?? null,
      amountCents: entry.amountCents,
      paymentMethod: entry.paymentMethod,
      referenceNumber: entry.referenceNumber,
      paidAt: entry.paidAt.toISOString(),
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
              tenant: { select: { fullName: true } },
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
        chargeId: entry.chargeId,
        chargePeriodMonth: entry.charge?.periodMonth ?? null,
        relatedEntryId: entry.relatedEntryId,
        relatedEntryNumber: entry.relatedEntry?.entryNumber ?? null,
        amountCents: entry.amountCents,
        paymentMethod: entry.paymentMethod,
        referenceNumber: entry.referenceNumber,
        paidAt: entry.paidAt.toISOString(),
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

    if (input.chargeId) {
      const charge = await this.prisma.rentCharge.findFirst({
        where: { id: input.chargeId, leaseId: input.leaseId },
      });
      if (!charge) {
        throw new BadRequestException('Selected charge does not belong to this lease');
      }
      if (charge.status === 'VOID') {
        throw new BadRequestException('Cannot apply payment to a voided charge');
      }
    }

    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
    if (Number.isNaN(paidAt.getTime())) {
      throw new BadRequestException('Invalid payment date');
    }

    const amountCents = toCents(input.amount);
    const entryNumber = generateEntryCode('RCPT');

    const createdId = await this.prisma.$transaction(async (tx) => {
      const entry = await tx.paymentEntry.create({
        data: {
          entryNumber,
          entryType: 'PAYMENT',
          leaseId: input.leaseId,
          chargeId: input.chargeId ?? null,
          amountCents,
          paymentMethod: input.paymentMethod,
          referenceNumber: input.referenceNumber ?? null,
          paidAt,
          reason: input.reason ?? null,
          recordedByUserId: actorId,
        },
      });

      if (input.chargeId) {
        await this.syncChargeStatus(tx, input.chargeId);
      }

      await this.auditService.record(
        {
          action: 'LEDGER_PAYMENT',
          entityType: 'PaymentEntry',
          entityId: entry.id,
          performedByUserId: actorId,
          metadata: {
            entryNumber,
            leaseId: input.leaseId,
            chargeId: input.chargeId ?? null,
            amountCents,
            paymentMethod: input.paymentMethod,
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
      <tr><td class="label">${escapeHtml(dict.receipt.date)}</td><td>${escapeHtml(entry.paidAt.slice(0, 10))}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.tenant)}</td><td>${escapeHtml(entry.tenantName)}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.propertyRoom)}</td><td>${escapeHtml(entry.buildingName)} — ${escapeHtml(dict.roomPrefix)} ${escapeHtml(entry.roomNumber)}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.leaseRef)}</td><td>${escapeHtml(entry.leaseNumber)}</td></tr>
      <tr><td class="label">${escapeHtml(dict.receipt.paymentMethod)}</td><td>${escapeHtml(methodLabel)}${entry.referenceNumber ? ` (${escapeHtml(entry.referenceNumber)})` : ''}</td></tr>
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
