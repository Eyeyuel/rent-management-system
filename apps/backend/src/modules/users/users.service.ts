import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UserRecord } from '@rent/shared-types';
import type {
  CreateUserInput,
  ResetUserPasswordInput,
  UpdateUserInput,
} from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { hashPassword } from '../auth/password.util.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listUsers(): Promise<UserRecord[]> {
    const now = new Date();
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
      include: {
        sessions: {
          where: {
            revokedAt: null,
            expiresAt: { gt: now },
          },
          select: { id: true },
        },
      },
    });

    return users.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
      activeSessionCount: u.sessions.length,
    }));
  }

  async createUser(input: CreateUserInput, actorId: string): Promise<UserRecord> {
    const existing = await this.prisma.user.findUnique({
      where: { username: input.username },
    });
    if (existing) {
      throw new ConflictException(`Username "${input.username}" is already taken`);
    }

    const { passwordHash, passwordSalt } = await hashPassword(input.password);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: input.username,
          fullName: input.fullName,
          role: input.role,
          passwordHash,
          passwordSalt,
          isActive: true,
        },
      });

      await this.auditService.record(
        {
          action: 'USER_CREATE',
          entityType: 'User',
          entityId: user.id,
          performedByUserId: actorId,
          metadata: { username: user.username, role: user.role },
        },
        tx,
      );
      return user;
    });

    return {
      id: created.id,
      username: created.username,
      fullName: created.fullName,
      role: created.role,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
      activeSessionCount: 0,
    };
  }

  async updateUser(id: string, input: UpdateUserInput, actorId: string): Promise<UserRecord> {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const willDisableAdmin =
      existing.role === 'ADMIN' &&
      existing.isActive &&
      ((input.isActive !== undefined && !input.isActive) ||
        (input.role !== undefined && input.role !== 'ADMIN'));

    if (willDisableAdmin) {
      const activeAdmins = await this.prisma.user.count({
        where: { deletedAt: null, role: 'ADMIN', isActive: true },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException('Cannot deactivate or demote the last active administrator');
      }
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          fullName: input.fullName,
          role: input.role,
          isActive: input.isActive,
        },
      });

      if (input.isActive === false) {
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: now },
        });
      }

      await this.auditService.record(
        {
          action: 'USER_UPDATE',
          entityType: 'User',
          entityId: id,
          performedByUserId: actorId,
          metadata: {
            fullName: user.fullName,
            role: user.role,
            isActive: user.isActive,
          },
        },
        tx,
      );

      return user;
    });

    const activeSessionCount = await this.prisma.session.count({
      where: { userId: id, revokedAt: null, expiresAt: { gt: now } },
    });

    return {
      id: updated.id,
      username: updated.username,
      fullName: updated.fullName,
      role: updated.role,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
      activeSessionCount,
    };
  }

  async resetPassword(
    id: string,
    input: ResetUserPasswordInput,
    actorId: string,
  ): Promise<{ revokedSessions: number }> {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const { passwordHash, passwordSalt } = await hashPassword(input.newPassword);
    const now = new Date();

    const revokedSessions = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { passwordHash, passwordSalt },
      });

      const revoked = await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.auditService.record(
        {
          action: 'USER_RESET_PASSWORD',
          entityType: 'User',
          entityId: id,
          performedByUserId: actorId,
          metadata: { username: existing.username },
        },
        tx,
      );

      return revoked.count;
    });

    return { revokedSessions };
  }

  async revokeSessions(id: string, actorId: string): Promise<{ revokedSessions: number }> {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const now = new Date();
    const revokedSessions = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.auditService.record(
        {
          action: 'USER_REVOKE_SESSIONS',
          entityType: 'User',
          entityId: id,
          performedByUserId: actorId,
          metadata: { username: existing.username, count: revoked.count },
        },
        tx,
      );

      return revoked.count;
    });

    return { revokedSessions };
  }
}
