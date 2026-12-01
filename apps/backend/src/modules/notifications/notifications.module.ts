import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.js';
import {
  NOTIFICATION_ADAPTER,
  NotificationsService,
  OfflineNoopNotificationAdapter,
} from './notifications.service.js';

@Module({
  controllers: [NotificationsController],
  providers: [
    OfflineNoopNotificationAdapter,
    {
      provide: NOTIFICATION_ADAPTER,
      useExisting: OfflineNoopNotificationAdapter,
    },
    NotificationsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
