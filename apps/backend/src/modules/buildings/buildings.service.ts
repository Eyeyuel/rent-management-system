import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BuildingDashboardOverview,
  BuildingMonthlyTrendPoint,
  BuildingRecord,
  ExpenseRecord,
  OverdueBalanceRow,
  PaginatedResult,
  PaymentEntryRecord,
  RoomRecord,
} from '@rent/shared-types';
import { toCents } from '@rent/shared-utils';
import type {
  CreateBuildingInput,
  CreateRoomInput,
  RoomQuery,
  UpdateBuildingInput,
  UpdateRoomInput,
} from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class BuildingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listBuildings(): Promise<BuildingRecord[]> {
    const rows = await this.prisma.building.findMany({
      where: { deletedAt: null },
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
      include: {
        rooms: {
          where: { deletedAt: null },
          select: { status: true },
        },
      },
    });

    return rows.map((b) => ({
      id: b.id,
      name: b.name,
      code: b.code,
      address: b.address,
      totalFloors: b.totalFloors,
      notes: b.notes,
      roomCount: b.rooms.length,
      occupiedRoomCount: b.rooms.filter((r) => r.status === 'OCCUPIED').length,
      vacantRoomCount: b.rooms.filter((r) => r.status === 'VACANT').length,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));
  }

  async createBuilding(input: CreateBuildingInput, actorId: string): Promise<BuildingRecord> {
    const existing = await this.prisma.building.findUnique({
      where: { code: input.code },
    });
    if (existing && !existing.deletedAt) {
      throw new ConflictException(`Building code "${input.code}" already exists`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const building = await tx.building.create({
        data: {
          name: input.name,
          code: input.code,
          address: input.address,
          totalFloors: input.totalFloors,
          notes: input.notes ?? null,
        },
      });
      await this.auditService.record(
        {
          action: 'BUILDING_CREATE',
          entityType: 'Building',
          entityId: building.id,
          performedByUserId: actorId,
          metadata: { code: building.code, name: building.name },
        },
        tx,
      );
      return building;
    });

    return {
      id: created.id,
      name: created.name,
      code: created.code,
      address: created.address,
      totalFloors: created.totalFloors,
      notes: created.notes,
      roomCount: 0,
      occupiedRoomCount: 0,
      vacantRoomCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateBuilding(
    id: string,
    input: UpdateBuildingInput,
    actorId: string,
  ): Promise<BuildingRecord> {
    const existing = await this.prisma.building.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Building not found');
    }

    if (input.code && input.code !== existing.code) {
      const clash = await this.prisma.building.findUnique({ where: { code: input.code } });
      if (clash) {
        throw new ConflictException(`Building code "${input.code}" is already in use`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const building = await tx.building.update({
        where: { id },
        data: {
          name: input.name,
          code: input.code,
          address: input.address,
          totalFloors: input.totalFloors,
          notes: input.notes,
        },
        include: {
          rooms: { where: { deletedAt: null }, select: { status: true } },
        },
      });
      await this.auditService.record(
        {
          action: 'BUILDING_UPDATE',
          entityType: 'Building',
          entityId: id,
          performedByUserId: actorId,
          metadata: { name: building.name, code: building.code },
        },
        tx,
      );
      return building;
    });

    return {
      id: updated.id,
      name: updated.name,
      code: updated.code,
      address: updated.address,
      totalFloors: updated.totalFloors,
      notes: updated.notes,
      roomCount: updated.rooms.length,
      occupiedRoomCount: updated.rooms.filter((r) => r.status === 'OCCUPIED').length,
      vacantRoomCount: updated.rooms.filter((r) => r.status === 'VACANT').length,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async archiveBuilding(id: string, actorId: string): Promise<{ archived: true }> {
    const existing = await this.prisma.building.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Building not found');
    }

    const activeLeases = await this.prisma.lease.count({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        room: { buildingId: id },
      },
    });
    if (activeLeases > 0) {
      throw new ConflictException('Cannot archive a building that still has active leases');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.room.updateMany({
        where: { buildingId: id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.building.update({
        where: { id },
        data: { deletedAt: now },
      });
      await this.auditService.record(
        {
          action: 'BUILDING_ARCHIVE',
          entityType: 'Building',
          entityId: id,
          performedByUserId: actorId,
          metadata: { code: existing.code, name: existing.name },
        },
        tx,
      );
    });

    return { archived: true };
  }

  async listRooms(query: RoomQuery): Promise<PaginatedResult<RoomRecord>> {
    const where: {
      deletedAt: null;
      buildingId?: string;
      status?: RoomQuery['status'];
      OR?: Array<Record<string, unknown>>;
    } = { deletedAt: null };

    if (query.buildingId) {
      where.buildingId = query.buildingId;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.search) {
      where.OR = [
        { roomNumber: { contains: query.search } },
        { roomType: { contains: query.search } },
        { building: { name: { contains: query.search } } },
        { building: { code: { contains: query.search } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        include: {
          building: { select: { name: true, code: true } },
          leases: {
            where: { status: 'ACTIVE', deletedAt: null },
            take: 1,
            include: { tenant: { select: { fullName: true } } },
          },
        },
        orderBy: [{ building: { code: 'asc' } }, { floor: 'asc' }, { roomNumber: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.room.count({ where }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        buildingId: r.buildingId,
        buildingName: r.building.name,
        buildingCode: r.building.code,
        roomNumber: r.roomNumber,
        floor: r.floor,
        roomType: r.roomType,
        monthlyRateCents: r.monthlyRateCents,
        status: r.status,
        notes: r.notes,
        activeTenantName: r.leases[0]?.tenant.fullName ?? null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async createRoom(input: CreateRoomInput, actorId: string): Promise<RoomRecord> {
    const building = await this.prisma.building.findFirst({
      where: { id: input.buildingId, deletedAt: null },
    });
    if (!building) {
      throw new NotFoundException('Building not found');
    }

    const clash = await this.prisma.room.findFirst({
      where: {
        buildingId: input.buildingId,
        roomNumber: input.roomNumber,
        deletedAt: null,
      },
    });
    if (clash) {
      throw new ConflictException(
        `Room "${input.roomNumber}" already exists in building "${building.code}"`,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const room = await tx.room.create({
        data: {
          buildingId: input.buildingId,
          roomNumber: input.roomNumber,
          floor: input.floor,
          roomType: input.roomType,
          monthlyRateCents: toCents(input.monthlyRate),
          status: input.status,
          notes: input.notes ?? null,
        },
        include: {
          building: { select: { name: true, code: true } },
        },
      });
      await this.auditService.record(
        {
          action: 'ROOM_CREATE',
          entityType: 'Room',
          entityId: room.id,
          performedByUserId: actorId,
          metadata: {
            buildingCode: building.code,
            roomNumber: room.roomNumber,
            monthlyRateCents: room.monthlyRateCents,
          },
        },
        tx,
      );
      return room;
    });

    return {
      id: created.id,
      buildingId: created.buildingId,
      buildingName: created.building.name,
      buildingCode: created.building.code,
      roomNumber: created.roomNumber,
      floor: created.floor,
      roomType: created.roomType,
      monthlyRateCents: created.monthlyRateCents,
      status: created.status,
      notes: created.notes,
      activeTenantName: null,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateRoom(id: string, input: UpdateRoomInput, actorId: string): Promise<RoomRecord> {
    const existing = await this.prisma.room.findFirst({
      where: { id, deletedAt: null },
      include: {
        leases: {
          where: { status: 'ACTIVE', deletedAt: null },
          take: 1,
          include: { tenant: { select: { fullName: true } } },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('Room not found');
    }

    if (input.status && input.status !== 'OCCUPIED' && existing.leases.length > 0) {
      throw new BadRequestException(
        'Cannot change room status away from OCCUPIED while a lease is active',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const room = await tx.room.update({
        where: { id },
        data: {
          roomNumber: input.roomNumber,
          floor: input.floor,
          roomType: input.roomType,
          monthlyRateCents:
            input.monthlyRate !== undefined ? toCents(input.monthlyRate) : undefined,
          status: input.status,
          notes: input.notes,
        },
        include: {
          building: { select: { name: true, code: true } },
        },
      });
      await this.auditService.record(
        {
          action: 'ROOM_UPDATE',
          entityType: 'Room',
          entityId: id,
          performedByUserId: actorId,
          metadata: { roomNumber: room.roomNumber, status: room.status },
        },
        tx,
      );
      return room;
    });

    return {
      id: updated.id,
      buildingId: updated.buildingId,
      buildingName: updated.building.name,
      buildingCode: updated.building.code,
      roomNumber: updated.roomNumber,
      floor: updated.floor,
      roomType: updated.roomType,
      monthlyRateCents: updated.monthlyRateCents,
      status: updated.status,
      notes: updated.notes,
      activeTenantName: existing.leases[0]?.tenant.fullName ?? null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async archiveRoom(id: string, actorId: string): Promise<{ archived: true }> {
    const existing = await this.prisma.room.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Room not found');
    }

    const activeLeases = await this.prisma.lease.count({
      where: { roomId: id, status: 'ACTIVE', deletedAt: null },
    });
    if (activeLeases > 0) {
      throw new ConflictException('Cannot archive a room with an active lease');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.room.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.auditService.record(
        {
          action: 'ROOM_ARCHIVE',
          entityType: 'Room',
          entityId: id,
          performedByUserId: actorId,
          metadata: { roomNumber: existing.roomNumber },
        },
        tx,
      );
    });

    return { archived: true };
  }

  async getBuildingDashboard(buildingId: string): Promise<BuildingDashboardOverview> {
    const building = await this.prisma.building.findFirst({
      where: { id: buildingId, deletedAt: null },
      include: {
        rooms: {
          where: { deletedAt: null },
          select: { id: true, status: true },
        },
        tenants: {
          where: { deletedAt: null },
          select: { id: true },
        },
      },
    });

    if (!building) {
      throw new NotFoundException('Building not found');
    }

    const totalRooms = building.rooms.length;
    const occupied = building.rooms.filter((r) => r.status === 'OCCUPIED').length;
    const vacant = building.rooms.filter((r) => r.status === 'VACANT').length;
    const maintenance = building.rooms.filter((r) => r.status === 'MAINTENANCE').length;
    const occupancyRatePercent =
      totalRooms > 0 ? Math.round((occupied / totalRooms) * 1000) / 10 : 0;

    const now = new Date();
    const monthKeys: string[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      monthKeys.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    const oldestMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

    const fourteenDaysAgo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 13),
    );
    const dayKeys: string[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      dayKeys.push(dt.toISOString().slice(0, 10));
    }

    const [activeLeases, charges, payments, expenses, recentPaymentRows, recentExpenseRows] =
      await Promise.all([
        this.prisma.lease.findMany({
          where: {
            status: 'ACTIVE',
            deletedAt: null,
            room: { buildingId },
          },
          include: {
            tenant: { select: { fullName: true, phone: true } },
            room: { select: { roomNumber: true } },
            charges: {
              where: { status: { not: 'VOID' } },
              include: { payments: { select: { amountCents: true } } },
            },
          },
          orderBy: { room: { roomNumber: 'asc' } },
        }),
        this.prisma.rentCharge.findMany({
          where: {
            status: { not: 'VOID' },
            lease: { deletedAt: null, room: { buildingId } },
          },
          include: {
            payments: { select: { amountCents: true } },
          },
        }),
        this.prisma.paymentEntry.findMany({
          where: {
            lease: { deletedAt: null, room: { buildingId } },
          },
          select: { amountCents: true, paidAt: true },
        }),
        this.prisma.expense.findMany({
          where: {
            isVoided: false,
            buildingId,
          },
          select: { amountCents: true, expenseDate: true },
        }),
        this.prisma.paymentEntry.findMany({
          where: { lease: { deletedAt: null, room: { buildingId } } },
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
          take: 6,
        }),
        this.prisma.expense.findMany({
          where: { buildingId },
          include: {
            building: { select: { name: true } },
            recordedBy: { select: { username: true } },
          },
          orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
          take: 6,
        }),
      ]);

    let totalBilledCents = 0;
    let totalOutstandingCents = 0;
    let openChargeCount = 0;
    const billedByMonth = new Map<string, number>();
    const billedByDay = new Map<string, number>();

    for (const charge of charges) {
      totalBilledCents += charge.amountCents;
      const chargePaid = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
      totalOutstandingCents += Math.max(0, charge.amountCents - chargePaid);
      if (charge.status === 'OPEN' || charge.status === 'PARTIAL') {
        openChargeCount += 1;
      }
      if (monthKeys.includes(charge.periodMonth)) {
        billedByMonth.set(
          charge.periodMonth,
          (billedByMonth.get(charge.periodMonth) ?? 0) + charge.amountCents,
        );
      }
      if (charge.createdAt >= fourteenDaysAgo) {
        const dayKey = charge.createdAt.toISOString().slice(0, 10);
        billedByDay.set(dayKey, (billedByDay.get(dayKey) ?? 0) + charge.amountCents);
      }
    }

    let totalCollectedCents = 0;
    const collectedByMonth = new Map<string, number>();
    const collectedByDay = new Map<string, number>();

    for (const payment of payments) {
      totalCollectedCents += payment.amountCents;
      if (payment.paidAt >= oldestMonthStart) {
        const monthKey = payment.paidAt.toISOString().slice(0, 7);
        if (monthKeys.includes(monthKey)) {
          collectedByMonth.set(
            monthKey,
            (collectedByMonth.get(monthKey) ?? 0) + payment.amountCents,
          );
        }
      }
      if (payment.paidAt >= fourteenDaysAgo) {
        const dayKey = payment.paidAt.toISOString().slice(0, 10);
        collectedByDay.set(dayKey, (collectedByDay.get(dayKey) ?? 0) + payment.amountCents);
      }
    }

    let totalExpensesCents = 0;
    const expensesByMonth = new Map<string, number>();
    const expensesByDay = new Map<string, number>();

    for (const expense of expenses) {
      totalExpensesCents += expense.amountCents;
      if (expense.expenseDate >= oldestMonthStart) {
        const monthKey = expense.expenseDate.toISOString().slice(0, 7);
        if (monthKeys.includes(monthKey)) {
          expensesByMonth.set(monthKey, (expensesByMonth.get(monthKey) ?? 0) + expense.amountCents);
        }
      }
      if (expense.expenseDate >= fourteenDaysAgo) {
        const dayKey = expense.expenseDate.toISOString().slice(0, 10);
        expensesByDay.set(dayKey, (expensesByDay.get(dayKey) ?? 0) + expense.amountCents);
      }
    }

    const monthlyTrend: BuildingMonthlyTrendPoint[] = monthKeys.map((month) => ({
      month,
      billedCents: billedByMonth.get(month) ?? 0,
      collectedCents: collectedByMonth.get(month) ?? 0,
      expensesCents: expensesByMonth.get(month) ?? 0,
    }));

    const overdueBalances: OverdueBalanceRow[] = [];
    for (const lease of activeLeases) {
      const overdueCharges = lease.charges.filter((c) => {
        const paid = c.payments.reduce((s, p) => s + p.amountCents, 0);
        return c.dueDate < now && c.amountCents - paid > 0;
      });
      if (overdueCharges.length === 0) {
        continue;
      }

      let overdueAmountCents = 0;
      let earliestDueDate = overdueCharges[0]!.dueDate;
      for (const c of overdueCharges) {
        const paid = c.payments.reduce((s, p) => s + p.amountCents, 0);
        overdueAmountCents += Math.max(0, c.amountCents - paid);
        if (c.dueDate < earliestDueDate) {
          earliestDueDate = c.dueDate;
        }
      }

      overdueBalances.push({
        leaseId: lease.id,
        leaseNumber: lease.leaseNumber,
        buildingName: building.name,
        roomNumber: lease.room.roomNumber,
        tenantName: lease.tenant.fullName,
        tenantPhone: lease.tenant.phone,
        overdueChargeCount: overdueCharges.length,
        earliestDueDate: earliestDueDate.toISOString(),
        overdueAmountCents,
      });
    }

    const recentPayments: PaymentEntryRecord[] = recentPaymentRows.map((entry) => ({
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
    }));

    const recentExpenses: ExpenseRecord[] = recentExpenseRows.map((e) => ({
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
    }));

    return {
      building: {
        id: building.id,
        name: building.name,
        code: building.code,
        address: building.address,
        totalFloors: building.totalFloors,
        notes: building.notes,
        roomCount: totalRooms,
        occupiedRoomCount: occupied,
        vacantRoomCount: vacant,
        createdAt: building.createdAt.toISOString(),
        updatedAt: building.updatedAt.toISOString(),
      },
      finance: {
        totalBilledCents,
        totalCollectedCents,
        totalOutstandingCents,
        totalExpensesCents,
        netOperatingCents: totalCollectedCents - totalExpensesCents,
        openChargeCount,
      },
      occupancyRatePercent,
      activeLeaseCount: activeLeases.length,
      tenantCount: building.tenants.length,
      overdueLeaseCount: overdueBalances.length,
      roomStatusBreakdown: {
        occupied,
        vacant,
        maintenance,
      },
      monthlyTrend,
      dailyCollectedSparkline: dayKeys.map((d) => collectedByDay.get(d) ?? 0),
      dailyBilledSparkline: dayKeys.map((d) => billedByDay.get(d) ?? 0),
      dailyExpenseSparkline: dayKeys.map((d) => expensesByDay.get(d) ?? 0),
      overdueBalances,
      recentPayments,
      recentExpenses,
    };
  }
}
