import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { LeaseRecord, PaginatedResult } from '@rent/shared-types';
import { toCents } from '@rent/shared-utils';
import type {
  CreateLeaseInput,
  LeaseQuery,
  RenewLeaseInput,
  TerminateLeaseInput,
} from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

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
  }): LeaseRecord {
    const totalChargedCents = row.charges
      .filter((c) => c.status !== 'VOID')
      .reduce((sum, c) => sum + c.amountCents, 0);
    const totalPaidCents = row.payments.reduce((sum, p) => sum + p.amountCents, 0);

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
      monthlyRentCents: row.monthlyRentCents,
      depositCents: row.depositCents,
      billingDay: row.billingDay,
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
        include: {
          room: { include: { building: { select: { name: true } } } },
          tenant: { select: { fullName: true, phone: true } },
          charges: { select: { amountCents: true, status: true } },
          payments: { select: { amountCents: true } },
        },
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
      this.prisma.room.findFirst({ where: { id: input.roomId, deletedAt: null } }),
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
          status: 'ACTIVE',
          notes: input.notes ?? null,
        },
        include: {
          room: { include: { building: { select: { name: true } } } },
          tenant: { select: { fullName: true, phone: true } },
          charges: { select: { amountCents: true, status: true } },
          payments: { select: { amountCents: true } },
        },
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

    const updated = await this.prisma.$transaction(async (tx) => {
      const lease = await tx.lease.update({
        where: { id },
        data: {
          endDate: newEndDate,
          monthlyRentCents:
            input.newMonthlyRent !== undefined ? toCents(input.newMonthlyRent) : undefined,
          notes: input.notes ?? existing.notes,
        },
        include: {
          room: { include: { building: { select: { name: true } } } },
          tenant: { select: { fullName: true, phone: true } },
          charges: { select: { amountCents: true, status: true } },
          payments: { select: { amountCents: true } },
        },
      });

      await this.auditService.record(
        {
          action: 'LEASE_RENEW',
          entityType: 'Lease',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            leaseNumber: lease.leaseNumber,
            newEndDate: newEndDate.toISOString(),
            monthlyRentCents: lease.monthlyRentCents,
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
        include: {
          room: { include: { building: { select: { name: true } } } },
          tenant: { select: { fullName: true, phone: true } },
          charges: { select: { amountCents: true, status: true } },
          payments: { select: { amountCents: true } },
        },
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
}
