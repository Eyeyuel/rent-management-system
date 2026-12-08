import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  LeaseRecord,
  LeaseRenewalRecord,
  LeaseUtilityConfigRecord,
  PaginatedResult,
} from '@rent/shared-types';
import { toCents } from '@rent/shared-utils';
import type {
  CreateLeaseInput,
  LeaseQuery,
  RenewLeaseInput,
  TerminateLeaseInput,
  UpdateLeaseBillingInput,
  UpdateLeaseLitigationInput,
} from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  createScheduledChargesForLease,
  getEndOfUtcDay,
  recalculateFutureOpenChargesForLease,
} from './lease-charges.helper.js';

const LEASE_RECORD_INCLUDE = {
  room: { include: { building: { select: { name: true } } } },
  tenant: { select: { fullName: true, phone: true } },
  charges: { select: { amountCents: true, status: true, dueDate: true } },
  payments: {
    select: {
      amountCents: true,
      entryType: true,
      reversals: { select: { id: true } },
      relatedEntry: { select: { entryType: true } },
    },
  },
  utilities: { orderBy: { createdAt: 'asc' as const } },
  renewals: {
    include: { performedBy: { select: { fullName: true, username: true } } },
    orderBy: { renewedAt: 'asc' as const },
  },
} as const;

function parseDateOrThrow(value: string, label: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid ${label}`);
  }
  return parsed;
}

@Injectable()
export class LeasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private toLeaseRecord(row: {
    id: string;
    leaseNumber: string;
    roomId: string;
    tenantId: string;
    startDate: Date;
    endDate: Date;
    monthlyRentCents: number;
    depositCents: number;
    billingDay: number;
    paymentFrequencyMonths: number;
    vatEnabled: boolean;
    withholdingRateBps: number;
    status: LeaseRecord['status'];
    isUnderLitigation: boolean;
    litigationSince: Date | null;
    litigationNotes: string | null;
    notes: string | null;
    terminatedAt: Date | null;
    terminationReason: string | null;
    createdAt: Date;
    updatedAt: Date;
    room: {
      roomNumber: string;
      sizeSqm: number | null;
      buildingId: string;
      building: { name: string };
    };
    tenant: { fullName: string; phone: string };
    charges: Array<{ amountCents: number; status: string; dueDate: Date }>;
    payments: Array<{
      amountCents: number;
      entryType: string;
      reversals: Array<{ id: string }>;
      relatedEntry: { entryType: string } | null;
    }>;
    utilities: Array<{
      id: string;
      leaseId: string;
      utilityTemplateId: string | null;
      name: string;
      lineType: LeaseUtilityConfigRecord['lineType'];
      billingMode: LeaseUtilityConfigRecord['billingMode'];
      fixedAmountCents: number;
      unitLabel: string | null;
      unitRateCents: number;
      lastMeterReading: number | null;
      isEnabled: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>;
    renewals: Array<{
      id: string;
      leaseId: string;
      previousEndDate: Date;
      newEndDate: Date;
      previousMonthlyRentCents: number;
      newMonthlyRentCents: number;
      previousPaymentFrequencyMonths: number;
      newPaymentFrequencyMonths: number;
      notes: string | null;
      performedByUserId: string | null;
      performedBy: { fullName: string; username: string } | null;
      renewedAt: Date;
    }>;
  }): LeaseRecord {
    const endOfToday = getEndOfUtcDay(new Date());
    const dueOrPaidCharges = row.charges.filter(
      (c) => c.status !== 'VOID' && (c.dueDate <= endOfToday || c.status === 'PAID'),
    );
    const futureScheduledCharges = row.charges.filter(
      (c) => c.status === 'OPEN' && c.dueDate > endOfToday,
    );
    const totalChargedCents = dueOrPaidCharges.reduce((sum, c) => sum + c.amountCents, 0);
    const scheduledFutureCents = futureScheduledCharges.reduce((sum, c) => sum + c.amountCents, 0);
    const totalPaidCents = row.payments
      .filter(
        (p) =>
          p.entryType !== 'DEPOSIT' &&
          !(p.entryType === 'REVERSAL' && p.relatedEntry?.entryType === 'DEPOSIT'),
      )
      .reduce((sum, p) => sum + p.amountCents, 0);
    const depositsCollectedCents = row.payments
      .filter((p) => p.entryType === 'DEPOSIT' && p.reversals.length === 0)
      .reduce((sum, p) => sum + p.amountCents, 0);
    const firstRenewal = row.renewals[0];
    const renewals: LeaseRenewalRecord[] = row.renewals.map((r) => ({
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
    }));

    return {
      id: row.id,
      leaseNumber: row.leaseNumber,
      roomId: row.roomId,
      roomNumber: row.room.roomNumber,
      roomSizeSqm: row.room.sizeSqm ?? null,
      buildingId: row.room.buildingId,
      buildingName: row.room.building.name,
      tenantId: row.tenantId,
      tenantName: row.tenant.fullName,
      tenantPhone: row.tenant.phone,
      startDate: row.startDate.toISOString(),
      endDate: row.endDate.toISOString(),
      initialEndDate: (firstRenewal?.previousEndDate ?? row.endDate).toISOString(),
      monthlyRentCents: row.monthlyRentCents,
      initialMonthlyRentCents: firstRenewal?.previousMonthlyRentCents ?? row.monthlyRentCents,
      depositCents: row.depositCents,
      depositsCollectedCents,
      billingDay: row.billingDay,
      paymentFrequencyMonths: row.paymentFrequencyMonths,
      vatEnabled: row.vatEnabled,
      withholdingRateBps: row.withholdingRateBps,
      utilities: row.utilities.map((u) => ({
        id: u.id,
        leaseId: u.leaseId,
        utilityTemplateId: u.utilityTemplateId,
        name: u.name,
        lineType: u.lineType,
        billingMode: u.billingMode,
        fixedAmountCents: u.fixedAmountCents,
        unitLabel: u.unitLabel,
        unitRateCents: u.unitRateCents,
        lastMeterReading: u.lastMeterReading,
        isEnabled: u.isEnabled,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
      })),
      renewals,
      status: row.status,
      isUnderLitigation: row.isUnderLitigation,
      litigationSince: row.litigationSince ? row.litigationSince.toISOString() : null,
      litigationNotes: row.litigationNotes,
      notes: row.notes,
      terminatedAt: row.terminatedAt?.toISOString() ?? null,
      terminationReason: row.terminationReason,
      totalChargedCents,
      totalPaidCents,
      balanceCents: totalChargedCents - totalPaidCents,
      scheduledChargeCount: futureScheduledCharges.length,
      scheduledFutureCents,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listLeases(query: LeaseQuery): Promise<PaginatedResult<LeaseRecord>> {
    const where: {
      deletedAt: null;
      status?: LeaseQuery['status'];
      room?: { buildingId: string };
      OR?: Array<Record<string, unknown>>;
    } = { deletedAt: null };

    if (query.status) {
      where.status = query.status;
    }
    if (query.buildingId) {
      where.room = { buildingId: query.buildingId };
    }
    if (query.search) {
      where.OR = [
        { leaseNumber: { contains: query.search } },
        { tenant: { fullName: { contains: query.search } } },
        { room: { roomNumber: { contains: query.search } } },
        { room: { building: { name: { contains: query.search } } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.lease.findMany({
        where,
        include: LEASE_RECORD_INCLUDE,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.lease.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toLeaseRecord(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getLeaseById(id: string): Promise<LeaseRecord> {
    const lease = await this.prisma.lease.findFirst({
      where: { id, deletedAt: null },
      include: LEASE_RECORD_INCLUDE,
    });
    if (!lease) {
      throw new NotFoundException('Lease not found');
    }
    return this.toLeaseRecord(lease);
  }

  async createLease(input: CreateLeaseInput, actorId: string): Promise<LeaseRecord> {
    const startDate = parseDateOrThrow(input.startDate, 'startDate');
    const endDate = parseDateOrThrow(input.endDate, 'endDate');
    if (endDate <= startDate) {
      throw new BadRequestException('Lease end date must be after start date');
    }

    const [room, tenant, activeOnRoom] = await Promise.all([
      this.prisma.room.findFirst({
        where: { id: input.roomId, deletedAt: null },
        include: {
          building: {
            select: {
              id: true,
              utilities: {
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
              },
            },
          },
        },
      }),
      this.prisma.tenant.findFirst({
        where: { id: input.tenantId, deletedAt: null },
      }),
      this.prisma.lease.count({
        where: { roomId: input.roomId, status: 'ACTIVE', deletedAt: null },
      }),
    ]);

    if (!room) {
      throw new NotFoundException('Room not found');
    }
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }
    if (tenant.buildingId !== room.buildingId) {
      throw new BadRequestException('Selected tenant and room must belong to the same building');
    }
    if (room.status !== 'VACANT' || activeOnRoom > 0) {
      throw new ConflictException(`Room ${room.roomNumber} is not vacant`);
    }

    const templateIdSet = new Set(room.building.utilities.map((item) => item.id));
    const utilityRows =
      input.utilities !== undefined
        ? input.utilities.map((item) => {
            if (item.utilityTemplateId && !templateIdSet.has(item.utilityTemplateId)) {
              throw new BadRequestException(
                'Utility template does not belong to selected building',
              );
            }
            return {
              utilityTemplateId: item.utilityTemplateId || null,
              name: item.name,
              lineType: item.lineType,
              billingMode: item.billingMode,
              fixedAmountCents: item.billingMode === 'FIXED' ? toCents(item.fixedAmount) : 0,
              unitLabel: item.billingMode === 'PER_SQM' ? item.unitLabel?.trim() || 'm²' : null,
              unitRateCents: item.billingMode === 'PER_SQM' ? toCents(item.unitRate) : 0,
              lastMeterReading: item.lastMeterReading ?? null,
              isEnabled: item.isEnabled,
            };
          })
        : room.building.utilities
            .filter((item) => item.isActive)
            .map((item) => ({
              utilityTemplateId: item.id,
              name: item.name,
              lineType: item.lineType,
              billingMode: item.billingMode,
              fixedAmountCents: item.defaultAmountCents,
              unitLabel: item.unitLabel,
              unitRateCents: item.unitRateCents,
              lastMeterReading: null,
              isEnabled: true,
            }));

    const withholdingRateBps = Math.round((input.withholdingRatePercent ?? 0) * 100);

    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const leaseNumber = `LSE-${new Date().getFullYear()}-${suffix}`;
    const paymentFrequencyMonths = input.paymentFrequencyMonths ?? 1;

    const created = await this.prisma.$transaction(async (tx) => {
      if (!tenant.isActive) {
        await tx.tenant.update({
          where: { id: tenant.id },
          data: { isActive: true },
        });
      }

      const lease = await tx.lease.create({
        data: {
          leaseNumber,
          roomId: input.roomId,
          tenantId: input.tenantId,
          startDate,
          endDate,
          monthlyRentCents: room.monthlyRateCents,
          depositCents: toCents(input.deposit),
          billingDay: input.billingDay,
          paymentFrequencyMonths,
          vatEnabled: input.vatEnabled,
          withholdingRateBps,
          status: 'ACTIVE',
          notes: input.notes ?? null,
          utilities: utilityRows.length > 0 ? { create: utilityRows } : undefined,
        },
        include: LEASE_RECORD_INCLUDE,
      });

      const createdCharges = await createScheduledChargesForLease(tx, {
        leaseId: lease.id,
        startDate,
        endDate,
        paymentFrequencyMonths,
        billingDay: lease.billingDay,
        monthlyRentCents: lease.monthlyRentCents,
        vatEnabled: lease.vatEnabled,
        withholdingRateBps: lease.withholdingRateBps,
        roomSizeSqm: room.sizeSqm ?? null,
        utilities: lease.utilities.map((u) => ({
          id: u.id,
          name: u.name,
          lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
          billingMode: u.billingMode,
          fixedAmountCents: u.fixedAmountCents,
          unitRateCents: u.unitRateCents,
          isEnabled: u.isEnabled,
        })),
      });

      let firstInvoicePaid = false;
      if (input.markFirstInvoicePaid && createdCharges.length > 0) {
        const firstCharge = createdCharges[0]!;
        const initialMethod = input.initialPaymentMethod ?? 'CASH';
        const supportsInitialBank =
          initialMethod === 'BANK_TRANSFER' ||
          initialMethod === 'CHECK' ||
          initialMethod === 'MOBILE_MONEY';
        let initialDepositDate: Date | null = null;
        if (initialMethod === 'CHECK' && input.initialDepositDate) {
          const parsedDeposit = new Date(input.initialDepositDate);
          if (Number.isNaN(parsedDeposit.getTime())) {
            throw new BadRequestException('Invalid initialDepositDate');
          }
          initialDepositDate = parsedDeposit;
        }
        const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
        const payRand = crypto.randomBytes(3).toString('hex').toUpperCase();
        await tx.paymentEntry.create({
          data: {
            entryNumber: `PAY-${stamp}-${payRand}`,
            entryType: 'PAYMENT',
            leaseId: lease.id,
            chargeId: firstCharge.id,
            amountCents: firstCharge.amountCents,
            paymentMethod: initialMethod,
            bankName: supportsInitialBank ? input.initialBankName?.trim() || null : null,
            chequeNumber:
              initialMethod === 'CHECK' ? input.initialChequeNumber?.trim() || null : null,
            referenceNumber: input.initialPaymentReference?.trim() || null,
            depositDate: initialDepositDate,
            paidAt: new Date(),
            recordedByUserId: actorId,
          },
        });
        await tx.rentCharge.update({
          where: { id: firstCharge.id },
          data: { status: 'PAID' },
        });
        firstInvoicePaid = true;
      }

      await tx.room.update({
        where: { id: input.roomId },
        data: { status: 'OCCUPIED' },
      });

      await this.auditService.record(
        {
          action: 'LEASE_CREATE',
          entityType: 'Lease',
          entityId: lease.id,
          performedByUserId: actorId,
          metadata: {
            leaseNumber: lease.leaseNumber,
            roomNumber: lease.room.roomNumber,
            tenantName: lease.tenant.fullName,
            monthlyRentCents: lease.monthlyRentCents,
            paymentFrequencyMonths,
            invoicesGeneratedCount: createdCharges.length,
            firstInvoicePaid,
            vatEnabled: lease.vatEnabled,
            withholdingRateBps: lease.withholdingRateBps,
          },
        },
        tx,
      );

      return tx.lease.findUniqueOrThrow({
        where: { id: lease.id },
        include: LEASE_RECORD_INCLUDE,
      });
    });

    return this.toLeaseRecord(created);
  }

  async renewLease(id: string, input: RenewLeaseInput, actorId: string): Promise<LeaseRecord> {
    const existing = await this.prisma.lease.findFirst({
      where: { id, deletedAt: null },
      include: {
        room: { select: { sizeSqm: true } },
        utilities: { where: { isEnabled: true }, orderBy: { createdAt: 'asc' } },
        charges: { select: { periodMonth: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Lease not found');
    }
    if (existing.status !== 'ACTIVE') {
      throw new BadRequestException('Only active leases can be renewed');
    }

    const newEndDate = parseDateOrThrow(input.newEndDate, 'newEndDate');
    if (newEndDate <= existing.endDate) {
      throw new BadRequestException('Renewal end date must be after current end date');
    }

    const nextMonthlyRentCents =
      input.newMonthlyRent !== undefined
        ? toCents(input.newMonthlyRent)
        : existing.monthlyRentCents;
    const nextPaymentFrequencyMonths =
      input.newPaymentFrequencyMonths ?? existing.paymentFrequencyMonths;

    const updated = await this.prisma.$transaction(async (tx) => {
      const renewal = await tx.leaseRenewal.create({
        data: {
          leaseId: id,
          previousEndDate: existing.endDate,
          newEndDate,
          previousMonthlyRentCents: existing.monthlyRentCents,
          newMonthlyRentCents: nextMonthlyRentCents,
          previousPaymentFrequencyMonths: existing.paymentFrequencyMonths,
          newPaymentFrequencyMonths: nextPaymentFrequencyMonths,
          notes: input.notes ?? null,
          performedByUserId: actorId,
        },
      });

      const lease = await tx.lease.update({
        where: { id },
        data: {
          endDate: newEndDate,
          monthlyRentCents: nextMonthlyRentCents,
          paymentFrequencyMonths: nextPaymentFrequencyMonths,
          notes: input.notes ?? existing.notes,
        },
      });

      const createdCharges = await createScheduledChargesForLease(tx, {
        leaseId: id,
        startDate: existing.endDate,
        endDate: newEndDate,
        paymentFrequencyMonths: nextPaymentFrequencyMonths,
        billingDay: lease.billingDay,
        monthlyRentCents: nextMonthlyRentCents,
        vatEnabled: lease.vatEnabled,
        withholdingRateBps: lease.withholdingRateBps,
        roomSizeSqm: existing.room.sizeSqm ?? null,
        utilities: existing.utilities.map((u) => ({
          id: u.id,
          name: u.name,
          lineType: u.lineType === 'SERVICE_FEE' ? 'SERVICE_FEE' : 'UTILITY',
          billingMode: u.billingMode,
          fixedAmountCents: u.fixedAmountCents,
          unitRateCents: u.unitRateCents,
          isEnabled: u.isEnabled,
        })),
        existingPeriodMonths: new Set(existing.charges.map((c) => c.periodMonth)),
      });

      await this.auditService.record(
        {
          action: 'LEASE_RENEW',
          entityType: 'Lease',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            renewalId: renewal.id,
            leaseNumber: lease.leaseNumber,
            previousEndDate: existing.endDate.toISOString(),
            newEndDate: newEndDate.toISOString(),
            previousMonthlyRentCents: existing.monthlyRentCents,
            newMonthlyRentCents: nextMonthlyRentCents,
            previousPaymentFrequencyMonths: existing.paymentFrequencyMonths,
            newPaymentFrequencyMonths: nextPaymentFrequencyMonths,
            invoicesGeneratedCount: createdCharges.length,
            notes: input.notes ?? null,
          },
        },
        tx,
      );
      return tx.lease.findUniqueOrThrow({
        where: { id },
        include: LEASE_RECORD_INCLUDE,
      });
    });

    return this.toLeaseRecord(updated);
  }

  async terminateLease(
    id: string,
    input: TerminateLeaseInput,
    actorId: string,
  ): Promise<LeaseRecord> {
    const existing = await this.prisma.lease.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Lease not found');
    }
    if (existing.status !== 'ACTIVE') {
      throw new BadRequestException('Lease is already closed');
    }

    const terminatedAt = input.terminatedAt
      ? parseDateOrThrow(input.terminatedAt, 'terminatedAt')
      : new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const voidedResult = await tx.rentCharge.updateMany({
        where: {
          leaseId: id,
          status: 'OPEN',
          dueDate: { gt: terminatedAt },
          payments: { none: {} },
        },
        data: {
          status: 'VOID',
          notes: 'Voided on lease termination',
        },
      });

      const lease = await tx.lease.update({
        where: { id },
        data: {
          status: 'TERMINATED',
          terminatedAt,
          terminationReason: input.reason,
        },
        include: LEASE_RECORD_INCLUDE,
      });

      await tx.room.update({
        where: { id: existing.roomId },
        data: { status: 'VACANT' },
      });

      await this.auditService.record(
        {
          action: 'LEASE_TERMINATE',
          entityType: 'Lease',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            leaseNumber: lease.leaseNumber,
            reason: input.reason,
            voidedFutureChargesCount: voidedResult.count,
          },
        },
        tx,
      );

      return lease;
    });

    return this.toLeaseRecord(updated);
  }

  async updateLeaseBilling(
    id: string,
    input: UpdateLeaseBillingInput,
    actorId: string,
  ): Promise<LeaseRecord> {
    const existing = await this.prisma.lease.findFirst({
      where: { id, deletedAt: null },
      include: {
        room: { select: { buildingId: true } },
        utilities: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('Lease not found');
    }

    const templateIds = input.utilities
      .map((item) => item.utilityTemplateId)
      .filter((value): value is string => Boolean(value));

    if (templateIds.length > 0) {
      const validTemplates = await this.prisma.utilityTemplate.findMany({
        where: {
          id: { in: templateIds },
          buildingId: existing.room.buildingId,
          deletedAt: null,
        },
        select: { id: true },
      });
      const validSet = new Set(validTemplates.map((t) => t.id));
      for (const templateId of templateIds) {
        if (!validSet.has(templateId)) {
          throw new BadRequestException('Utility template does not belong to lease building');
        }
      }
    }

    const withholdingRateBps = Math.round((input.withholdingRatePercent ?? 0) * 100);
    const utilityRows = input.utilities.map((item) => ({
      utilityTemplateId: item.utilityTemplateId || null,
      name: item.name,
      lineType: item.lineType,
      billingMode: item.billingMode,
      fixedAmountCents: item.billingMode === 'FIXED' ? toCents(item.fixedAmount) : 0,
      unitLabel: item.billingMode === 'PER_SQM' ? item.unitLabel?.trim() || 'm²' : null,
      unitRateCents: item.billingMode === 'PER_SQM' ? toCents(item.unitRate) : 0,
      lastMeterReading: null,
      isEnabled: item.isEnabled,
    }));

    const updated = await this.prisma.$transaction(async (tx) => {
      // Capture lease-managed ChargeLineItem IDs before deleteMany triggers onDelete: SetNull
      const previousConfigIds = existing.utilities.map((u) => u.id);
      const previousLeaseLineItemIds =
        previousConfigIds.length > 0
          ? (
              await tx.chargeLineItem.findMany({
                where: { leaseUtilityConfigId: { in: previousConfigIds } },
                select: { id: true },
              })
            ).map((item) => item.id)
          : [];

      await tx.leaseUtilityConfig.deleteMany({
        where: { leaseId: id },
      });

      const lease = await tx.lease.update({
        where: { id },
        data: {
          vatEnabled: input.vatEnabled,
          withholdingRateBps,
          utilities: utilityRows.length > 0 ? { create: utilityRows } : undefined,
        },
      });

      const recalculatedCount = await recalculateFutureOpenChargesForLease(
        tx,
        id,
        new Date(),
        previousLeaseLineItemIds,
      );

      await this.auditService.record(
        {
          action: 'LEASE_UPDATE',
          entityType: 'Lease',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            leaseNumber: lease.leaseNumber,
            vatEnabled: lease.vatEnabled,
            withholdingRateBps: lease.withholdingRateBps,
            utilityCount: utilityRows.length,
            recalculatedFutureChargesCount: recalculatedCount,
          },
        },
        tx,
      );

      return tx.lease.findUniqueOrThrow({
        where: { id },
        include: LEASE_RECORD_INCLUDE,
      });
    });

    return this.toLeaseRecord(updated);
  }

  async updateLeaseLitigation(
    id: string,
    input: UpdateLeaseLitigationInput,
    actorId: string,
  ): Promise<LeaseRecord> {
    const existing = await this.prisma.lease.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Lease not found');
    }

    const litigationSince = input.isUnderLitigation
      ? input.litigationSince
        ? parseDateOrThrow(input.litigationSince, 'litigation date')
        : (existing.litigationSince ?? new Date())
      : null;
    const litigationNotes = input.isUnderLitigation ? input.litigationNotes?.trim() || null : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.lease.update({
        where: { id },
        data: {
          isUnderLitigation: input.isUnderLitigation,
          litigationSince,
          litigationNotes,
        },
      });

      await this.auditService.record(
        {
          action: 'LEASE_LITIGATION_UPDATED',
          entityType: 'Lease',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            leaseNumber: existing.leaseNumber,
            isUnderLitigation: input.isUnderLitigation,
            litigationSince: litigationSince ? litigationSince.toISOString() : null,
            litigationNotes,
          },
        },
        tx,
      );

      return tx.lease.findUniqueOrThrow({
        where: { id },
        include: LEASE_RECORD_INCLUDE,
      });
    });

    return this.toLeaseRecord(updated);
  }
}
