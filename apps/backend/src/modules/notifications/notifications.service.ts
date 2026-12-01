import { Inject, Injectable } from '@nestjs/common';
import type { NotificationLogRecord, NotificationStatus } from '@rent/shared-types';
import type { SendNotificationPreviewInput } from '@rent/shared-validation';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

export const NOTIFICATION_ADAPTER = Symbol('NOTIFICATION_ADAPTER');

export interface NotificationAdapter {
  readonly mode: string;
  dispatch(input: SendNotificationPreviewInput): Promise<{ status: NotificationStatus }>;
}

/**
 * Default offline-safe notification adapter. Core app workflows never block
 * on internet availability; future SMS/email gateways can replace this provider.
 */
@Injectable()
export class OfflineNoopNotificationAdapter implements NotificationAdapter {
  readonly mode = 'offline-noop';

  async dispatch(_input: SendNotificationPreviewInput): Promise<{ status: NotificationStatus }> {
    return { status: 'SKIPPED_OFFLINE' };
  }
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Inject(NOTIFICATION_ADAPTER) private readonly adapter: NotificationAdapter,
  ) {}

  async listLogs(): Promise<{ adapterMode: string; items: NotificationLogRecord[] }> {
    const rows = await this.prisma.notificationLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return {
      adapterMode: this.adapter.mode,
      items: rows.map((row) => ({
        id: row.id,
        channel: row.channel,
        recipient: row.recipient,
        subject: row.subject,
        message: row.message,
        status: row.status,
        relatedEntity: row.relatedEntity,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async queueOfflinePreview(
    input: SendNotificationPreviewInput,
    actorId: string,
  ): Promise<NotificationLogRecord> {
    const dispatchResult = await this.adapter.dispatch(input);
    const created = await this.prisma.$transaction(async (tx) => {
      const log = await tx.notificationLog.create({
        data: {
          channel: input.channel,
          recipient: input.recipient,
          subject: input.subject,
          message: input.message,
          status: dispatchResult.status,
          relatedEntity: input.relatedEntity ?? null,
        },
      });
      await this.auditService.record(
        {
          action: 'NOTIFICATION_DISPATCH',
          entityType: 'NotificationLog',
          entityId: log.id,
          performedByUserId: actorId,
          metadata: { channel: input.channel, status: dispatchResult.status },
        },
        tx,
      );
      return log;
    });

    return {
      id: created.id,
      channel: created.channel,
      recipient: created.recipient,
      subject: created.subject,
      message: created.message,
      status: created.status,
      relatedEntity: created.relatedEntity,
      createdAt: created.createdAt.toISOString(),
    };
  }
}
