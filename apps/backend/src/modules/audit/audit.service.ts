import { Injectable } from '@nestjs/common';
import type { AuditLogRecord, PaginatedResult } from '@rent/shared-types';
import type { AuditLogQuery } from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';

export interface RecordAuditInput {
  action: string;
  entityType: string;
  entityId?: string | null;
  performedByUserId?: string | null;
  metadata?: Record<string, unknown> | null;
}

type AuditWriter = {
  auditLog: {
    create: (args: {
      data: {
        action: string;
        entityType: string;
        entityId?: string | null;
        performedByUserId?: string | null;
        metadata?: string | null;
      };
    }) => Promise<unknown>;
  };
};

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: RecordAuditInput, writer: AuditWriter = this.prisma): Promise<void> {
    await writer.auditLog.create({
      data: {
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        performedByUserId: input.performedByUserId ?? null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
  }

  async listLogs(query: AuditLogQuery): Promise<PaginatedResult<AuditLogRecord>> {
    const where: {
      entityType?: string;
      action?: string;
      OR?: Array<Record<string, unknown>>;
    } = {};

    if (query.entityType) {
      where.entityType = query.entityType;
    }
    if (query.action) {
      where.action = query.action;
    }
    if (query.search) {
      where.OR = [
        { action: { contains: query.search } },
        { entityType: { contains: query.search } },
        { entityId: { contains: query.search } },
        { metadata: { contains: query.search } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          performedBy: {
            select: { username: true, fullName: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        metadata: row.metadata,
        performedByUserId: row.performedByUserId,
        performedByUsername: row.performedBy?.username ?? null,
        performedByFullName: row.performedBy?.fullName ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}
