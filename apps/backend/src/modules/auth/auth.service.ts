import crypto from 'node:crypto';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import type {
  AuthSessionResponse,
  AuthSetupStatusResponse,
  AuthUserSummary,
  UserRole,
} from '@rent/shared-types';
import type { LoginInput, SetupAdminInput } from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { LoginRateLimiter } from './login-rate-limiter.js';
import { hashPassword, verifyDummyPassword, verifyPassword } from './password.util.js';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function toUserSummary(user: {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}): AuthUserSummary {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly loginRateLimiter: LoginRateLimiter,
  ) {}

  async getSetupStatus(): Promise<AuthSetupStatusResponse> {
    const activeCount = await this.prisma.user.count({
      where: { deletedAt: null },
    });
    return { needsSetup: activeCount === 0 };
  }

  async setupAdmin(input: SetupAdminInput): Promise<AuthSessionResponse> {
    const { passwordHash, passwordSalt } = await hashPassword(input.password);
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const existingCount = await tx.user.count({ where: { deletedAt: null } });
      if (existingCount > 0) {
        throw new ConflictException('Initial administrator account has already been configured');
      }

      const user = await tx.user.create({
        data: {
          username: input.username,
          fullName: input.fullName,
          passwordHash,
          passwordSalt,
          role: 'ADMIN',
          isActive: true,
        },
      });

      await tx.session.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'AUTH_SETUP_ADMIN',
          entityType: 'User',
          entityId: user.id,
          performedByUserId: user.id,
          metadata: JSON.stringify({ username: user.username, role: user.role }),
        },
      });

      return user;
    });

    return {
      token: rawToken,
      user: toUserSummary(createdUser),
    };
  }

  async login(input: LoginInput): Promise<AuthSessionResponse> {
    this.loginRateLimiter.assertNotLocked(input.username);

    const user = await this.prisma.user.findUnique({
      where: { username: input.username },
    });

    if (!user || user.deletedAt !== null || !user.isActive) {
      await verifyDummyPassword(input.password);
      const failure = this.loginRateLimiter.recordFailure(input.username);
      await this.prisma.auditLog.create({
        data: {
          action: failure.locked ? 'AUTH_LOGIN_LOCKED' : 'AUTH_LOGIN_FAILED',
          entityType: 'User',
          entityId: user?.id ?? null,
          performedByUserId: null,
          metadata: JSON.stringify({ username: input.username, attempts: failure.attempts }),
        },
      });
      throw new UnauthorizedException('Invalid username or password');
    }

    const valid = await verifyPassword(input.password, user.passwordHash, user.passwordSalt);
    if (!valid) {
      const failure = this.loginRateLimiter.recordFailure(input.username);
      await this.prisma.auditLog.create({
        data: {
          action: failure.locked ? 'AUTH_LOGIN_LOCKED' : 'AUTH_LOGIN_FAILED',
          entityType: 'User',
          entityId: user.id,
          performedByUserId: user.id,
          metadata: JSON.stringify({ username: input.username, attempts: failure.attempts }),
        },
      });
      throw new UnauthorizedException('Invalid username or password');
    }

    this.loginRateLimiter.clear(input.username);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      await tx.session.deleteMany({
        where: {
          OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }],
        },
      });

      await tx.session.create({
        data: {
          tokenHash,
          userId: user.id,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'AUTH_LOGIN',
          entityType: 'User',
          entityId: user.id,
          performedByUserId: user.id,
        },
      });
    });

    return {
      token: rawToken,
      user: toUserSummary(user),
    };
  }

  async validateSession(rawToken: string): Promise<AuthUserSummary | null> {
    const tokenHash = hashSessionToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      return null;
    }

    if (session.user.deletedAt !== null || !session.user.isActive) {
      return null;
    }

    return toUserSummary(session.user);
  }

  async logout(rawToken: string, userId: string): Promise<void> {
    const tokenHash = hashSessionToken(rawToken);

    await this.prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          action: 'AUTH_LOGOUT',
          entityType: 'User',
          entityId: userId,
          performedByUserId: userId,
        },
      });
    });
  }
}
