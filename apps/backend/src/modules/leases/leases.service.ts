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
} from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

const LEASE_RECORD_INCLUDE = {
  room: { include: { building: { select: { name: true } } } },
  tenant: { select: { fullName: true, phone: true } },
  charges: { select: { amountCents: true, status: true } },
  payments: { select: { amountCents: true } },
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
    vatEnabled: boolean;
    withholdingRateBps: number;
    status: LeaseRecord['status'];
    notes: string | null;
    terminatedAt: Date | null;
    terminationReason: string | null;
    createdAt: Date;
    updatedAt: Date;
    room: { roomNumber: string; buildingId: string; building: { name: string } };
    tenant: { fullName: string; phone: string };
    charges: Array<{ amountCents: number; status: string }>;
    payments: Array<{ amountCents: number }>;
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
      notes: string | null;
      performedByUserId: string | null;
      performedBy: { fullName: string; username: string } | null;
      renewedAt: Date;
    }>;
  }): LeaseRecord {
    const totalChargedCents = row.charges
      .filter((c) => c.status !== 'VOID')
      .reduce((sum, c) => sum + c.amountCents, 0);
    const totalPaidCents = row.payments.reduce((sum, p) => sum + p.amountCents, 0);
    const firstRenewal = row.renewals[0];
    const renewals: LeaseRenewalRecord[] = row.renewals.map((r) => ({
      id: r.id,
      leaseId: r.leaseId,
      previousEndDate: r.previousEndDate.toISOString(),
      newEndDate: r.newEndDate.toISOString(),
      previousMonthlyRentCents: r.previousMonthlyRentCents,
      newMonthlyRentCents: r.newMonthlyRentCents,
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
      billingDay: row.billingDay,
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
      notes: row.notes,
      terminatedAt: row.terminatedAt?.toISOString() ?? null,
      terminationReason: row.terminationReason,
      totalChargedCents,
      totalPaidCents,
      balanceCents: totalChargedCents - totalPaidCents,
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
        where: { id: input.tenantId, deletedAt: null, isActive: true },
      }),
      this.prisma.lease.count({
        where: { roomId: input.roomId, status: 'ACTIVE', deletedAt: null },
      }),
    ]);

    if (!room) {
      throw new NotFoundException('Room not found');
    }
    if (!tenant) {
      throw new NotFoundException('Active tenant not found');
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
              fixedAmountCents: toCents(item.fixedAmount),
              unitLabel: item.unitLabel || null,
              unitRateCents: toCents(item.unitRate),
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

    const created = await this.prisma.$transaction(async (tx) => {
      const lease = await tx.lease.create({
        data: {
          leaseNumber,
          roomId: input.roomId,
          tenantId: input.tenantId,
          startDate,
          endDate,
          monthlyRentCents: toCents(input.monthlyRent),
          depositCents: toCents(input.deposit),
          billingDay: input.billingDay,
          vatEnabled: input.vatEnabled,
          withholdingRateBps,
          status: 'ACTIVE',
          notes: input.notes ?? null,
          utilities: utilityRows.length > 0 ? { create: utilityRows } : undefined,
        },
        include: LEASE_RECORD_INCLUDE,
      });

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
            vatEnabled: lease.vatEnabled,
            withholdingRateBps: lease.withholdingRateBps,
          },
        },
        tx,
      );

      return lease;
    });

    return this.toLeaseRecord(created);
  }

  async renewLease(id: string, input: RenewLeaseInput, actorId: string): Promise<LeaseRecord> {
    const existing = await this.prisma.lease.findFirst({
      where: { id, deletedAt: null },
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

    const updated = await this.prisma.$transaction(async (tx) => {
      const renewal = await tx.leaseRenewal.create({
        data: {
          leaseId: id,
          previousEndDate: existing.endDate,
          newEndDate,
          previousMonthlyRentCents: existing.monthlyRentCents,
          newMonthlyRentCents: nextMonthlyRentCents,
          notes: input.notes ?? null,
          performedByUserId: actorId,
        },
      });

      const lease = await tx.lease.update({
        where: { id },
        data: {
          endDate: newEndDate,
          monthlyRentCents: nextMonthlyRentCents,
          notes: input.notes ?? existing.notes,
        },
        include: LEASE_RECORD_INCLUDE,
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
            notes: input.notes ?? null,
          },
        },
        tx,
      );
      return lease;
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

    const priorReadingByTemplate = new Map<string, number>();
    const priorReadingByName = new Map<string, number>();
    for (const row of existing.utilities) {
      if (row.lastMeterReading !== null) {
        if (row.utilityTemplateId) {
          priorReadingByTemplate.set(row.utilityTemplateId, row.lastMeterReading);
        }
        priorReadingByName.set(row.name.toLowerCase(), row.lastMeterReading);
      }
    }

    const withholdingRateBps = Math.round((input.withholdingRatePercent ?? 0) * 100);
    const utilityRows = input.utilities.map((item) => ({
      utilityTemplateId: item.utilityTemplateId || null,
      name: item.name,
      lineType: item.lineType,
      billingMode: item.billingMode,
      fixedAmountCents: toCents(item.fixedAmount),
      unitLabel: item.unitLabel || null,
      unitRateCents: toCents(item.unitRate),
      lastMeterReading:
        item.lastMeterReading !== undefined
          ? item.lastMeterReading
          : ((item.utilityTemplateId
              ? priorReadingByTemplate.get(item.utilityTemplateId)
              : undefined) ??
            priorReadingByName.get(item.name.toLowerCase()) ??
            null),
      isEnabled: item.isEnabled,
    }));

    const updated = await this.prisma.$transaction(async (tx) => {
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
        include: LEASE_RECORD_INCLUDE,
      });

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
          },
        },
        tx,
      );

      return lease;
    });

    return this.toLeaseRecord(updated);
  }
}
