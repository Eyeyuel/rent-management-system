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
  UtilityTemplateRecord,
} from '@rent/shared-types';
import { formatRoomNumber, isRoomNumberValidForFloor, toCents } from '@rent/shared-utils';
import type {
  CreateBuildingInput,
  CreateRoomInput,
  CreateUtilityTemplateInput,
  RoomQuery,
  UpdateBuildingInput,
  UpdateRoomInput,
  UpdateUtilityTemplateInput,
} from '@rent/shared-validation';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { computeOverdueDaysAndBucket } from '../../services/report-scope-formatter.js';
import { AuditService } from '../audit/audit.service.js';
import { buildUpcomingPaymentReminders } from '../finance/upcoming-reminders.helper.js';
import {
  getEndOfUtcDay,
  recalculateFutureOpenChargesForLease,
} from '../leases/lease-charges.helper.js';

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
      defaultVatEnabled: b.defaultVatEnabled,
      defaultWithholdingRateBps: b.defaultWithholdingRateBps,
      notes: b.notes,
      roomCount: b.rooms.length,
      occupiedRoomCount: b.rooms.filter((r) => r.status === 'OCCUPIED').length,
      vacantRoomCount: b.rooms.filter((r) => r.status === 'VACANT').length,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));
  }

  async createBuilding(input: CreateBuildingInput, actorId: string): Promise<BuildingRecord> {
    const existing = await this.prisma.building.findFirst({
      where: { code: input.code, deletedAt: null },
    });
    if (existing) {
      throw new ConflictException(`Building code "${input.code}" already exists`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const building = await tx.building.create({
        data: {
          name: input.name,
          code: input.code,
          address: input.address,
          totalFloors: input.totalFloors,
          defaultVatEnabled: input.defaultVatEnabled ?? false,
          defaultWithholdingRateBps: Math.round((input.defaultWithholdingRatePercent ?? 0) * 100),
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
      defaultVatEnabled: created.defaultVatEnabled,
      defaultWithholdingRateBps: created.defaultWithholdingRateBps,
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
      const clash = await this.prisma.building.findFirst({
        where: { code: input.code, deletedAt: null, NOT: { id } },
      });
      if (clash) {
        throw new ConflictException(`Building code "${input.code}" is already in use`);
      }
    }

    if (input.totalFloors !== undefined && input.totalFloors < existing.totalFloors) {
      const maxRoomFloor = await this.prisma.room.aggregate({
        where: { buildingId: id, deletedAt: null },
        _max: { floor: true },
      });
      if (maxRoomFloor._max.floor !== null && maxRoomFloor._max.floor > input.totalFloors) {
        throw new ConflictException(
          `Cannot reduce total floors to ${input.totalFloors} while rooms exist on floor ${maxRoomFloor._max.floor}`,
        );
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
          defaultVatEnabled: input.defaultVatEnabled,
          defaultWithholdingRateBps:
            input.defaultWithholdingRatePercent !== undefined
              ? Math.round(input.defaultWithholdingRatePercent * 100)
              : undefined,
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
      defaultVatEnabled: updated.defaultVatEnabled,
      defaultWithholdingRateBps: updated.defaultWithholdingRateBps,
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
      throw new ConflictException('Cannot delete a building that still has active leases');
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

  private toRoomRecord(
    room: {
      id: string;
      buildingId: string;
      roomNumber: string;
      floor: number;
      roomType: string;
      sizeSqm: number | null;
      monthlyRateCents: number;
      status: RoomRecord['status'];
      notes: string | null;
      createdAt: Date;
      updatedAt: Date;
      building: { name: string; code: string };
    },
    activeTenantName: string | null,
  ): RoomRecord {
    return {
      id: room.id,
      buildingId: room.buildingId,
      buildingName: room.building.name,
      buildingCode: room.building.code,
      roomNumber: room.roomNumber,
      floor: room.floor,
      roomType: room.roomType,
      sizeSqm: room.sizeSqm ?? null,
      monthlyRateCents: room.monthlyRateCents,
      status: room.status,
      notes: room.notes,
      activeTenantName,
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
    };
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
        { notes: { contains: query.search } },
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
      items: rows.map((r) => this.toRoomRecord(r, r.leases[0]?.tenant.fullName ?? null)),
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

    if (input.status === ('OCCUPIED' as string)) {
      throw new BadRequestException(
        'New rooms cannot be created as OCCUPIED; create an active lease instead',
      );
    }

    if (input.floor > building.totalFloors) {
      throw new BadRequestException(
        `Floor ${input.floor} exceeds building "${building.code}" maximum floor (${building.totalFloors})`,
      );
    }

    const roomNumber = input.roomNumber.trim().toUpperCase();
    if (!isRoomNumberValidForFloor(roomNumber, input.floor)) {
      throw new BadRequestException(
        `Room number "${roomNumber}" does not match floor ${input.floor} format (${formatRoomNumber(input.floor, 1)}–${formatRoomNumber(input.floor, 99)})`,
      );
    }

    const clash = await this.prisma.room.findFirst({
      where: {
        buildingId: input.buildingId,
        roomNumber,
        deletedAt: null,
      },
    });
    if (clash) {
      throw new ConflictException(
        `Room "${roomNumber}" already exists in building "${building.code}"`,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const room = await tx.room.create({
        data: {
          buildingId: input.buildingId,
          roomNumber,
          floor: input.floor,
          roomType: input.roomType,
          sizeSqm: input.sizeSqm ?? null,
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
            sizeSqm: room.sizeSqm,
            monthlyRateCents: room.monthlyRateCents,
          },
        },
        tx,
      );
      return room;
    });

    return this.toRoomRecord(created, null);
  }

  async updateRoom(id: string, input: UpdateRoomInput, actorId: string): Promise<RoomRecord> {
    const existing = await this.prisma.room.findFirst({
      where: { id, deletedAt: null },
      include: {
        building: { select: { code: true, totalFloors: true } },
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

    if (input.status === 'OCCUPIED' && existing.leases.length === 0) {
      throw new BadRequestException('Room can only be marked OCCUPIED by creating an active lease');
    }

    const nextFloor = input.floor ?? existing.floor;
    const nextRoomNumber = (input.roomNumber ?? existing.roomNumber).trim().toUpperCase();

    if (input.floor !== undefined || input.roomNumber !== undefined) {
      if (nextFloor > existing.building.totalFloors) {
        throw new BadRequestException(
          `Floor ${nextFloor} exceeds building "${existing.building.code}" maximum floor (${existing.building.totalFloors})`,
        );
      }

      if (!isRoomNumberValidForFloor(nextRoomNumber, nextFloor)) {
        throw new BadRequestException(
          `Room number "${nextRoomNumber}" does not match floor ${nextFloor} format (${formatRoomNumber(nextFloor, 1)}–${formatRoomNumber(nextFloor, 99)})`,
        );
      }

      const clash = await this.prisma.room.findFirst({
        where: {
          buildingId: existing.buildingId,
          roomNumber: nextRoomNumber,
          id: { not: id },
          deletedAt: null,
        },
      });
      if (clash) {
        throw new ConflictException(
          `Room "${nextRoomNumber}" already exists in building "${existing.building.code}"`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const room = await tx.room.update({
        where: { id },
        data: {
          roomNumber: input.roomNumber !== undefined ? nextRoomNumber : undefined,
          floor: input.floor,
          roomType: input.roomType,
          sizeSqm: input.sizeSqm,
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
          metadata: { roomNumber: room.roomNumber, sizeSqm: room.sizeSqm, status: room.status },
        },
        tx,
      );
      return room;
    });

    return this.toRoomRecord(updated, existing.leases[0]?.tenant.fullName ?? null);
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
      throw new ConflictException('Cannot delete a room with an active lease');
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
          select: { id: true, status: true, createdAt: true },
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

    const [
      activeLeases,
      allOccupancyLeases,
      charges,
      payments,
      expenses,
      recentPaymentRows,
      recentExpenseRows,
    ] = await Promise.all([
      this.prisma.lease.findMany({
        where: {
          status: 'ACTIVE',
          deletedAt: null,
          room: { buildingId },
        },
        include: {
          tenant: { select: { id: true, fullName: true, phone: true } },
          room: { select: { id: true, roomNumber: true, floor: true, sizeSqm: true } },
          utilities: true,
          charges: {
            where: { status: { not: 'VOID' } },
            include: { payments: { select: { amountCents: true } } },
          },
        },
        orderBy: { room: { roomNumber: 'asc' } },
      }),
      this.prisma.lease.findMany({
        where: {
          deletedAt: null,
          room: { buildingId },
          startDate: { lte: now },
        },
        select: {
          roomId: true,
          startDate: true,
          endDate: true,
          terminatedAt: true,
          status: true,
        },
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
          NOT: [
            { entryType: 'DEPOSIT' as const },
            {
              entryType: 'REVERSAL' as const,
              relatedEntry: { is: { entryType: 'DEPOSIT' as const } },
            },
          ],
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

    const endOfToday = getEndOfUtcDay(now);
    let totalBilledCents = 0;
    let totalOutstandingCents = 0;
    let openChargeCount = 0;
    let scheduledFutureCents = 0;
    let scheduledChargeCount = 0;
    const billedByMonth = new Map<string, number>();
    const billedByDay = new Map<string, number>();

    for (const charge of charges) {
      const chargePaid = charge.payments.reduce((sum, p) => sum + p.amountCents, 0);
      const remaining = Math.max(0, charge.amountCents - chargePaid);

      if (charge.status === 'OPEN' && charge.dueDate > endOfToday) {
        scheduledFutureCents += remaining;
        scheduledChargeCount += 1;
        continue;
      }

      totalBilledCents += charge.amountCents;
      totalOutstandingCents += remaining;
      if (charge.status === 'OPEN') {
        openChargeCount += 1;
      }
      if (monthKeys.includes(charge.periodMonth)) {
        billedByMonth.set(
          charge.periodMonth,
          (billedByMonth.get(charge.periodMonth) ?? 0) + charge.amountCents,
        );
      }
      if (charge.dueDate >= fourteenDaysAgo && charge.dueDate <= endOfToday) {
        const dayKey = charge.dueDate.toISOString().slice(0, 10);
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
        const outstanding = Math.max(0, c.amountCents - paid);
        overdueAmountCents += outstanding;
        if (c.dueDate < earliestDueDate) {
          earliestDueDate = c.dueDate;
        }
      }

      const { daysOverdue, agingBucket } = computeOverdueDaysAndBucket(earliestDueDate, now);
      overdueBalances.push({
        leaseId: lease.id,
        leaseNumber: lease.leaseNumber,
        buildingName: building.name,
        floor: lease.room.floor,
        roomNumber: lease.room.roomNumber,
        tenantName: lease.tenant.fullName,
        tenantPhone: lease.tenant.phone,
        overdueChargeCount: overdueCharges.length,
        earliestDueDate: earliestDueDate.toISOString(),
        daysOverdue,
        agingBucket,
        overdueAmountCents,
      });
    }

    const upcomingPaymentReminders = buildUpcomingPaymentReminders(
      activeLeases.map((lease) => ({
        id: lease.id,
        leaseNumber: lease.leaseNumber,
        billingDay: lease.billingDay,
        buildingId: building.id,
        buildingName: building.name,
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
          paidCents: c.payments.reduce((s, p) => s + p.amountCents, 0),
          status: c.status,
        })),
      })),
      { now, withinDays: 10 },
    );

    const recentPayments: PaymentEntryRecord[] = recentPaymentRows.map((entry) => ({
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

    const dailyOccupancySparkline = dayKeys.map((dayKey, index) => {
      if (index === dayKeys.length - 1) {
        return occupancyRatePercent;
      }
      const dayEnd = new Date(`${dayKey}T23:59:59.999Z`);
      const roomsAtDay = building.rooms.filter((r) => r.createdAt <= dayEnd).length;
      if (roomsAtDay === 0) {
        return 0;
      }
      const occupiedRoomIds = new Set(
        allOccupancyLeases
          .filter(
            (l) =>
              l.startDate <= dayEnd &&
              l.endDate >= dayEnd &&
              (l.terminatedAt === null || l.terminatedAt > dayEnd),
          )
          .map((l) => l.roomId),
      );
      return Math.round((occupiedRoomIds.size / roomsAtDay) * 1000) / 10;
    });

    return {
      building: {
        id: building.id,
        name: building.name,
        code: building.code,
        address: building.address,
        totalFloors: building.totalFloors,
        defaultVatEnabled: building.defaultVatEnabled,
        defaultWithholdingRateBps: building.defaultWithholdingRateBps,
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
        expenseCount: expenses.length,
        netOperatingCents: totalCollectedCents - totalExpensesCents,
        openChargeCount,
        scheduledFutureCents,
        scheduledChargeCount,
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
      sparklineDates: dayKeys,
      dailyOccupancySparkline,
      dailyCollectedSparkline: dayKeys.map((d) => collectedByDay.get(d) ?? 0),
      dailyBilledSparkline: dayKeys.map((d) => billedByDay.get(d) ?? 0),
      dailyExpenseSparkline: dayKeys.map((d) => expensesByDay.get(d) ?? 0),
      overdueBalances,
      upcomingPaymentReminders,
      recentPayments,
      recentExpenses,
    };
  }

  async listUtilities(buildingId: string): Promise<UtilityTemplateRecord[]> {
    const building = await this.prisma.building.findFirst({
      where: { id: buildingId, deletedAt: null },
      select: { id: true },
    });
    if (!building) {
      throw new NotFoundException('Building not found');
    }

    const rows = await this.prisma.utilityTemplate.findMany({
      where: { buildingId, deletedAt: null },
      orderBy: [{ name: 'asc' }],
    });

    return rows.map((u) => ({
      id: u.id,
      buildingId: u.buildingId,
      name: u.name,
      lineType: u.lineType,
      billingMode: u.billingMode,
      defaultAmountCents: u.defaultAmountCents,
      unitLabel: u.unitLabel,
      unitRateCents: u.unitRateCents,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }));
  }

  async createUtility(
    buildingId: string,
    input: CreateUtilityTemplateInput,
    actorId: string,
  ): Promise<UtilityTemplateRecord> {
    const building = await this.prisma.building.findFirst({
      where: { id: buildingId, deletedAt: null },
      select: { id: true },
    });
    if (!building) {
      throw new NotFoundException('Building not found');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const utility = await tx.utilityTemplate.create({
        data: {
          buildingId,
          name: input.name,
          lineType: input.lineType,
          billingMode: input.billingMode,
          defaultAmountCents: input.billingMode === 'FIXED' ? toCents(input.defaultAmount ?? 0) : 0,
          unitLabel: input.billingMode === 'PER_SQM' ? input.unitLabel?.trim() || 'm²' : null,
          unitRateCents: input.billingMode === 'PER_SQM' ? toCents(input.unitRate ?? 0) : 0,
          isActive: input.isActive ?? true,
        },
      });
      const syncedLeaseCount = input.applyToActiveLeases
        ? await this.syncUtilityTemplateToActiveLeases(tx, utility, utility.name)
        : 0;
      await this.auditService.record(
        {
          action: 'UTILITY_TEMPLATE_CREATE',
          entityType: 'UtilityTemplate',
          entityId: utility.id,
          performedByUserId: actorId,
          metadata: {
            buildingId,
            name: utility.name,
            billingMode: utility.billingMode,
            applyToActiveLeases: Boolean(input.applyToActiveLeases),
            syncedLeaseCount,
          },
        },
        tx,
      );
      return utility;
    });

    return {
      id: created.id,
      buildingId: created.buildingId,
      name: created.name,
      lineType: created.lineType,
      billingMode: created.billingMode,
      defaultAmountCents: created.defaultAmountCents,
      unitLabel: created.unitLabel,
      unitRateCents: created.unitRateCents,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateUtility(
    id: string,
    input: UpdateUtilityTemplateInput,
    actorId: string,
  ): Promise<UtilityTemplateRecord> {
    const existing = await this.prisma.utilityTemplate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Utility template not found');
    }

    const nextMode = input.billingMode ?? existing.billingMode;
    const updated = await this.prisma.$transaction(async (tx) => {
      const utility = await tx.utilityTemplate.update({
        where: { id },
        data: {
          name: input.name,
          lineType: input.lineType,
          billingMode: input.billingMode,
          defaultAmountCents:
            nextMode === 'FIXED'
              ? input.defaultAmount !== undefined
                ? toCents(input.defaultAmount)
                : existing.defaultAmountCents
              : 0,
          unitLabel:
            nextMode === 'PER_SQM' ? input.unitLabel?.trim() || existing.unitLabel || 'm²' : null,
          unitRateCents:
            nextMode === 'PER_SQM'
              ? input.unitRate !== undefined
                ? toCents(input.unitRate)
                : existing.unitRateCents
              : 0,
          isActive: input.isActive,
        },
      });
      const syncedLeaseCount = input.applyToActiveLeases
        ? await this.syncUtilityTemplateToActiveLeases(tx, utility, existing.name)
        : 0;
      await this.auditService.record(
        {
          action: 'UTILITY_TEMPLATE_UPDATE',
          entityType: 'UtilityTemplate',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            name: utility.name,
            billingMode: utility.billingMode,
            isActive: utility.isActive,
            applyToActiveLeases: Boolean(input.applyToActiveLeases),
            syncedLeaseCount,
          },
        },
        tx,
      );
      return utility;
    });

    return {
      id: updated.id,
      buildingId: updated.buildingId,
      name: updated.name,
      lineType: updated.lineType,
      billingMode: updated.billingMode,
      defaultAmountCents: updated.defaultAmountCents,
      unitLabel: updated.unitLabel,
      unitRateCents: updated.unitRateCents,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  private async syncUtilityTemplateToActiveLeases(
    tx: Prisma.TransactionClient,
    utility: {
      id: string;
      buildingId: string;
      name: string;
      lineType: 'BASE_RENT' | 'UTILITY' | 'SERVICE_FEE';
      billingMode: 'FIXED' | 'PER_SQM';
      defaultAmountCents: number;
      unitLabel: string | null;
      unitRateCents: number;
      isActive: boolean;
    },
    matchName: string,
  ): Promise<number> {
    const activeLeases = await tx.lease.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        room: { buildingId: utility.buildingId },
      },
      select: {
        id: true,
        utilities: {
          select: { id: true, utilityTemplateId: true, name: true },
        },
      },
    });

    const normalizedMatch = matchName.trim().toLowerCase();
    for (const lease of activeLeases) {
      const existingConfig = lease.utilities.find(
        (u) =>
          u.utilityTemplateId === utility.id || u.name.trim().toLowerCase() === normalizedMatch,
      );
      if (existingConfig) {
        await tx.leaseUtilityConfig.update({
          where: { id: existingConfig.id },
          data: {
            utilityTemplateId: utility.id,
            name: utility.name,
            lineType: utility.lineType,
            billingMode: utility.billingMode,
            fixedAmountCents: utility.defaultAmountCents,
            unitLabel: utility.unitLabel,
            unitRateCents: utility.unitRateCents,
            isEnabled: utility.isActive,
          },
        });
      } else {
        await tx.leaseUtilityConfig.create({
          data: {
            leaseId: lease.id,
            utilityTemplateId: utility.id,
            name: utility.name,
            lineType: utility.lineType,
            billingMode: utility.billingMode,
            fixedAmountCents: utility.defaultAmountCents,
            unitLabel: utility.unitLabel,
            unitRateCents: utility.unitRateCents,
            lastMeterReading: null,
            isEnabled: utility.isActive,
          },
        });
      }

      await recalculateFutureOpenChargesForLease(tx, lease.id, new Date());
    }

    return activeLeases.length;
  }

  async archiveUtility(id: string, actorId: string): Promise<{ archived: true }> {
    const existing = await this.prisma.utilityTemplate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Utility template not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.utilityTemplate.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
      await this.auditService.record(
        {
          action: 'UTILITY_TEMPLATE_ARCHIVE',
          entityType: 'UtilityTemplate',
          entityId: id,
          performedByUserId: actorId,
          metadata: { name: existing.name },
        },
        tx,
      );
    });

    return { archived: true };
  }
}
