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
  LateFeeDecisionStatus,
  MonthlyBillingPreviewLeaseRow,
  OverdueChargePromptRecord,
  PaginatedResult,
  PaymentEntryRecord,
  PdfTemplatePayload,
  RentChargeRecord,
} from '@rent/shared-types';
import { formatCents, toCents } from '@rent/shared-utils';
import type {
  ApplyLateFeeInput,
  CreateAdjustmentInput,
  CreateChargeLineItemInput,
  CreateExpenseInput,
  GenerateChargesInput,
  LedgerQuery,
  PaginationQuery,
  RecordPaymentInput,
  ReversePaymentInput,
  SkipLateFeeInput,
  VoidExpenseInput,
} from '@rent/shared-validation';
import {
  ETHIOPIC_FONT_STACK,
  getBackendTranslations,
  getIntlLocale,
} from '../../common/i18n/backend-i18n.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

const VAT_RATE_BPS = 1500;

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

function calculateChargeFinancials(params: {
  baseRentCents: number;
  vatRateBps: number;
  withholdingRateBps: number;
  utilitiesTotalCents: number;
  lateFeeCents: number;
}): {
  vatCents: number;
  withholdingCents: number;
  amountCents: number;
} {
  // VAT (15%) and Withholding apply strictly to Base Rent, never to utilities or late fees.
  const vatCents = Math.round((params.baseRentCents * params.vatRateBps) / 10000);
  const withholdingCents = Math.round((params.baseRentCents * params.withholdingRateBps) / 10000);
  const amountCents = Math.max(
    0,
    params.baseRentCents +
      vatCents -
      withholdingCents +
      params.utilitiesTotalCents +
      params.lateFeeCents,
  );
  return { vatCents, withholdingCents, amountCents };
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
    lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE' | 'LATE_FEE';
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
    dueDate: Date;
    amountCents: number;
    baseRentCents: number;
    utilitiesTotalCents: number;
    lateFeeCents: number;
    vatRateBps: number;
    vatCents: number;
    withholdingRateBps: number;
    withholdingCents: number;
    lateFeeDecision: LateFeeDecisionStatus;
    lateFeeDecisionAt: Date | null;
    lateFeeNote: string | null;
    status: 'OPEN' | 'PARTIAL' | 'PAID' | 'VOID';
    notes: string | null;
    createdAt: Date;
    lease: {
      leaseNumber: string;
      room: { roomNumber: string; building: { name: string } };
      tenant: { fullName: string };
    };
    payments: Array<{ amountCents: number }>;
    lineItems: Array<{
      id: string;
      chargeId: string;
      leaseUtilityConfigId: string | null;
      lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE' | 'LATE_FEE';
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
      periodMonth: c.periodMonth,
      dueDate: c.dueDate.toISOString(),
      amountCents: c.amountCents,
      baseRentCents: c.baseRentCents,
      utilitiesTotalCents: c.utilitiesTotalCents,
      lateFeeCents: c.lateFeeCents,
      vatRateBps: c.vatRateBps,
      vatCents: c.vatCents,
      withholdingRateBps: c.withholdingRateBps,
      withholdingCents: c.withholdingCents,
      lateFeeDecision: c.lateFeeDecision,
      lateFeeDecisionAt: c.lateFeeDecisionAt?.toISOString() ?? null,
      lateFeeNote: c.lateFeeNote,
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
    const lateFeeCents = charge.lineItems
      .filter((item) => item.lineType === 'LATE_FEE')
      .reduce((sum, item) => sum + item.amountCents, 0);

    const { vatCents, withholdingCents, amountCents } = calculateChargeFinancials({
      baseRentCents,
      vatRateBps: charge.vatRateBps,
      withholdingRateBps: charge.withholdingRateBps,
      utilitiesTotalCents,
      lateFeeCents,
    });

    await tx.rentCharge.update({
      where: { id: chargeId },
      data: {
        baseRentCents,
        utilitiesTotalCents,
        lateFeeCents,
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
            tenant: { select: { fullName: true } },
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
          lineItems: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: [{ periodMonth: 'desc' }, { dueDate: 'asc' }],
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

  async previewMonthlyBilling(
    periodMonth: string,
    buildingId?: string,
  ): Promise<MonthlyBillingPreviewLeaseRow[]> {
    const [yearStr, monthStr] = periodMonth.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    if (Number.isNaN(year) || Number.isNaN(monthIndex)) {
      throw new BadRequestException('Invalid periodMonth format');
    }
    const periodStart = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
    const periodEnd = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59));

    const activeLeases = await this.prisma.lease.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        startDate: { lte: periodEnd },
        endDate: { gte: periodStart },
        ...(buildingId ? { room: { buildingId } } : {}),
      },
      include: {
        room: {
          include: {
            building: { select: { id: true, name: true } },
          },
        },
        tenant: { select: { fullName: true } },
        charges: {
          where: { periodMonth },
          select: { id: true },
        },
        utilities: {
          where: { isEnabled: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: [{ room: { building: { name: 'asc' } } }, { room: { roomNumber: 'asc' } }],
    });

    return activeLeases.map((lease) => {
      const baseRentCents = lease.monthlyRentCents;
      const vatRateBps = lease.vatEnabled ? VAT_RATE_BPS : 0;
      const fixedUtilitiesTotalCents = lease.utilities
        .filter((u) => u.billingMode === 'FIXED')
        .reduce((sum, u) => sum + u.fixedAmountCents, 0);
      const { vatCents, withholdingCents } = calculateChargeFinancials({
        baseRentCents,
        vatRateBps,
        withholdingRateBps: lease.withholdingRateBps,
        utilitiesTotalCents: fixedUtilitiesTotalCents,
        lateFeeCents: 0,
      });

      return {
        leaseId: lease.id,
        leaseNumber: lease.leaseNumber,
        roomNumber: lease.room.roomNumber,
        tenantName: lease.tenant.fullName,
        alreadyGenerated: lease.charges.length > 0,
        baseRentCents,
        vatEnabled: lease.vatEnabled,
        vatRateBps,
        vatCents,
        withholdingRateBps: lease.withholdingRateBps,
        withholdingCents,
        utilities: lease.utilities.map((u) => ({
          leaseUtilityConfigId: u.id,
          name: u.name,
          lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
          billingMode: u.billingMode,
          fixedAmountCents: u.fixedAmountCents,
          unitLabel: u.unitLabel,
          unitRateCents: u.unitRateCents,
          lastMeterReading: u.lastMeterReading,
        })),
      };
    });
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
        utilities: {
          where: { isEnabled: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    const overrideMap = new Map(
      (input.overrides ?? []).map((entry) => [entry.leaseId, entry.items] as const),
    );

    const result = await this.prisma.$transaction(async (tx) => {
      let createdCount = 0;
      let skippedCount = 0;

      for (const lease of activeLeases) {
        if (lease.charges.length > 0) {
          skippedCount += 1;
          continue;
        }

        const baseRentCents = lease.monthlyRentCents;
        const vatRateBps = lease.vatEnabled ? VAT_RATE_BPS : 0;
        const withholdingRateBps = lease.withholdingRateBps;
        const leaseOverrides = overrideMap.get(lease.id) ?? [];
        const matchedOverrideIndices = new Set<number>();

        const lineItemsToCreate: Array<{
          leaseUtilityConfigId?: string | null;
          lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE' | 'LATE_FEE';
          label: string;
          quantity?: number | null;
          amountCents: number;
          previousReading?: number | null;
          currentReading?: number | null;
          unitRateCents?: number | null;
        }> = [
          {
            lineType: 'BASE_RENT',
            label: 'Base Monthly Rent',
            amountCents: baseRentCents,
          },
        ];

        const meterReadingUpdates: Array<{ id: string; reading: number }> = [];

        for (const config of lease.utilities) {
          const overrideIdx = leaseOverrides.findIndex(
            (item, idx) =>
              !matchedOverrideIndices.has(idx) &&
              (item.leaseUtilityConfigId === config.id ||
                (!item.leaseUtilityConfigId &&
                  item.label.trim().toLowerCase() === config.name.toLowerCase())),
          );

          if (overrideIdx >= 0) {
            matchedOverrideIndices.add(overrideIdx);
            const override = leaseOverrides[overrideIdx]!;
            const lineType =
              override.lineType === 'SERVICE_FEE' || override.lineType === 'UTILITY'
                ? override.lineType
                : config.lineType === 'SERVICE_FEE'
                  ? 'SERVICE_FEE'
                  : 'UTILITY';
            const label = override.label.trim() || config.name;

            if (config.billingMode === 'METERED' || override.currentReading !== undefined) {
              const previousReading = override.previousReading ?? config.lastMeterReading ?? 0;
              if (override.currentReading !== undefined) {
                if (override.currentReading < previousReading) {
                  throw new BadRequestException(
                    `Current reading for ${label} cannot be less than previous reading`,
                  );
                }
                const unitRateCents =
                  override.unitRate !== undefined
                    ? toCents(override.unitRate)
                    : config.unitRateCents;
                const computedAmountCents = Math.round(
                  (override.currentReading - previousReading) * unitRateCents,
                );
                const amountCents =
                  override.amount !== undefined ? toCents(override.amount) : computedAmountCents;

                if (amountCents > 0) {
                  lineItemsToCreate.push({
                    leaseUtilityConfigId: config.id,
                    lineType,
                    label,
                    quantity: override.currentReading - previousReading,
                    amountCents,
                    previousReading,
                    currentReading: override.currentReading,
                    unitRateCents,
                  });
                }
                meterReadingUpdates.push({ id: config.id, reading: override.currentReading });
              } else if (override.amount !== undefined && toCents(override.amount) > 0) {
                lineItemsToCreate.push({
                  leaseUtilityConfigId: config.id,
                  lineType,
                  label,
                  amountCents: toCents(override.amount),
                });
              }
            } else {
              const amountCents =
                override.amount !== undefined ? toCents(override.amount) : config.fixedAmountCents;
              if (amountCents > 0) {
                lineItemsToCreate.push({
                  leaseUtilityConfigId: config.id,
                  lineType,
                  label,
                  amountCents,
                });
              }
            }
          } else if (config.billingMode === 'FIXED' && config.fixedAmountCents > 0) {
            lineItemsToCreate.push({
              leaseUtilityConfigId: config.id,
              lineType: config.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
              label: config.name,
              amountCents: config.fixedAmountCents,
            });
          }
        }

        // Ad-hoc utility/service overrides not tied to an existing LeaseUtilityConfig
        leaseOverrides.forEach((override, idx) => {
          if (matchedOverrideIndices.has(idx)) {
            return;
          }
          const unitRateCents =
            override.unitRate !== undefined ? toCents(override.unitRate) : undefined;
          let amountCents = override.amount !== undefined ? toCents(override.amount) : 0;
          if (
            override.amount === undefined &&
            override.currentReading !== undefined &&
            unitRateCents !== undefined
          ) {
            const prev = override.previousReading ?? 0;
            if (override.currentReading < prev) {
              throw new BadRequestException(
                `Current reading for ${override.label} cannot be less than previous reading`,
              );
            }
            amountCents = Math.round((override.currentReading - prev) * unitRateCents);
          }

          if (amountCents > 0) {
            lineItemsToCreate.push({
              lineType: override.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
              label: override.label,
              amountCents,
              previousReading: override.previousReading ?? null,
              currentReading: override.currentReading ?? null,
              unitRateCents: unitRateCents ?? null,
            });
          }
        });

        const utilitiesTotalCents = lineItemsToCreate
          .filter((item) => item.lineType === 'UTILITY' || item.lineType === 'SERVICE_FEE')
          .reduce((sum, item) => sum + item.amountCents, 0);

        const { vatCents, withholdingCents, amountCents } = calculateChargeFinancials({
          baseRentCents,
          vatRateBps,
          withholdingRateBps,
          utilitiesTotalCents,
          lateFeeCents: 0,
        });

        await tx.rentCharge.create({
          data: {
            leaseId: lease.id,
            periodMonth: input.periodMonth,
            dueDate: computeDueDateForPeriod(input.periodMonth, lease.billingDay),
            baseRentCents,
            utilitiesTotalCents,
            lateFeeCents: 0,
            vatRateBps,
            vatCents,
            withholdingRateBps,
            withholdingCents,
            amountCents,
            status: 'OPEN',
            lineItems: { create: lineItemsToCreate },
          },
        });

        for (const readingUpdate of meterReadingUpdates) {
          await tx.leaseUtilityConfig.update({
            where: { id: readingUpdate.id },
            data: { lastMeterReading: readingUpdate.reading },
          });
        }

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

      if (lineItem.lineType === 'LATE_FEE') {
        const remainingLateFees = await tx.chargeLineItem.count({
          where: { chargeId, lineType: 'LATE_FEE' },
        });
        if (remainingLateFees === 0) {
          await tx.rentCharge.update({
            where: { id: chargeId },
            data: {
              lateFeeDecision: 'PENDING',
              lateFeeDecisionAt: null,
              lateFeeNote: null,
            },
          });
        }
      }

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

  async listOverduePrompts(buildingId?: string): Promise<OverdueChargePromptRecord[]> {
    const now = new Date();
    const rows = await this.prisma.rentCharge.findMany({
      where: {
        status: { in: ['OPEN', 'PARTIAL'] },
        dueDate: { lt: now },
        lateFeeDecision: 'PENDING',
        lease: {
          deletedAt: null,
          ...(buildingId ? { room: { buildingId } } : {}),
        },
      },
      include: {
        lease: {
          include: {
            tenant: { select: { fullName: true, phone: true } },
            room: {
              include: {
                building: { select: { id: true, name: true } },
              },
            },
          },
        },
        payments: { select: { amountCents: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const nowMs = now.getTime();
    return rows
      .map((c) => {
        const paidCents = c.payments.reduce((sum, p) => sum + p.amountCents, 0);
        const outstandingCents = Math.max(0, c.amountCents - paidCents);
        const daysOverdue = Math.max(1, Math.floor((nowMs - c.dueDate.getTime()) / 86_400_000));
        return {
          chargeId: c.id,
          leaseId: c.leaseId,
          leaseNumber: c.lease.leaseNumber,
          buildingId: c.lease.room.building.id,
          buildingName: c.lease.room.building.name,
          roomNumber: c.lease.room.roomNumber,
          tenantName: c.lease.tenant.fullName,
          tenantPhone: c.lease.tenant.phone,
          periodMonth: c.periodMonth,
          dueDate: c.dueDate.toISOString(),
          daysOverdue,
          totalAmountCents: c.amountCents,
          paidCents,
          outstandingCents,
          lateFeeCents: c.lateFeeCents,
          lateFeeDecision: c.lateFeeDecision,
        };
      })
      .filter((row) => row.outstandingCents > 0);
  }

  async applyLateFee(
    chargeId: string,
    input: ApplyLateFeeInput,
    actorId: string,
  ): Promise<RentChargeRecord> {
    const existing = await this.prisma.rentCharge.findUnique({ where: { id: chargeId } });
    if (!existing) {
      throw new NotFoundException('Rent charge not found');
    }
    if (existing.status === 'VOID' || existing.status === 'PAID') {
      throw new BadRequestException('Late fee can only be applied to open or partial charges');
    }

    const amountCents = toCents(input.amount);
    const label = input.reason?.trim() ? `Late Fee — ${input.reason.trim()}` : 'Late Fee';

    await this.prisma.$transaction(async (tx) => {
      await tx.chargeLineItem.create({
        data: {
          chargeId,
          lineType: 'LATE_FEE',
          label,
          amountCents,
          notes: input.reason ?? null,
        },
      });

      await tx.rentCharge.update({
        where: { id: chargeId },
        data: {
          lateFeeDecision: 'APPLIED',
          lateFeeDecisionAt: new Date(),
          lateFeeNote: input.reason ?? null,
        },
      });

      await this.recalculateChargeTotals(tx, chargeId);

      await this.auditService.record(
        {
          action: 'CHARGE_LATE_FEE_APPLY',
          entityType: 'RentCharge',
          entityId: chargeId,
          performedByUserId: actorId,
          metadata: {
            amountCents,
            reason: input.reason ?? null,
          },
        },
        tx,
      );
    });

    return this.getFormattedCharge(chargeId);
  }

  async skipLateFee(
    chargeId: string,
    input: SkipLateFeeInput,
    actorId: string,
  ): Promise<RentChargeRecord> {
    const existing = await this.prisma.rentCharge.findUnique({ where: { id: chargeId } });
    if (!existing) {
      throw new NotFoundException('Rent charge not found');
    }
    if (existing.status === 'VOID') {
      throw new BadRequestException('Cannot update a voided charge');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rentCharge.update({
        where: { id: chargeId },
        data: {
          lateFeeDecision: 'SKIPPED',
          lateFeeDecisionAt: new Date(),
          lateFeeNote: input.reason ?? null,
        },
      });

      await this.auditService.record(
        {
          action: 'CHARGE_LATE_FEE_SKIP',
          entityType: 'RentCharge',
          entityId: chargeId,
          performedByUserId: actorId,
          metadata: {
            reason: input.reason ?? null,
          },
        },
        tx,
      );
    });

    return this.getFormattedCharge(chargeId);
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
          line.previousReading !== null && line.currentReading !== null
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
    <div class="badge">${escapeHtml(charge.periodMonth)} · ${escapeHtml(statusLabel)}</div>
  </div>

  <div class="meta-grid">
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.receipt.tenant)}:</span>${escapeHtml(charge.tenantName)}</div>
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.receipt.leaseRef)}:</span>${escapeHtml(charge.leaseNumber)}</div>
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.receipt.propertyRoom)}:</span>${escapeHtml(charge.buildingName)} — ${escapeHtml(dict.roomPrefix)} ${escapeHtml(charge.roomNumber)}</div>
    <div class="meta-item"><span class="meta-label">${escapeHtml(dict.invoice.dueDate)}:</span>${escapeHtml(charge.dueDate.slice(0, 10))}</div>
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
      ${
        charge.lateFeeCents > 0
          ? `<tr>
              <td colspan="3" class="summary-label">${escapeHtml(dict.invoice.lateFeeTotal)}</td>
              <td class="num">+ ${escapeHtml(formatCents(charge.lateFeeCents, 'ETB', intlLocale))}</td>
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
