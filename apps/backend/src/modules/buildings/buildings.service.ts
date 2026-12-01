import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { BuildingRecord, PaginatedResult, RoomRecord } from '@rent/shared-types';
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
}
