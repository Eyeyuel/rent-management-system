import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { AuthUserSummary, NotificationLogRecord } from '@rent/shared-types';
import { sendNotificationPreviewSchema } from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { NotificationsService } from './notifications.service.js';

class SendNotificationPreviewDto extends createZodDto(sendNotificationPreviewSchema) {}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  listLogs(): Promise<{ adapterMode: string; items: NotificationLogRecord[] }> {
    return this.notificationsService.listLogs();
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  queueOfflinePreview(
    @Body() body: SendNotificationPreviewDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<NotificationLogRecord> {
    return this.notificationsService.queueOfflinePreview(body, user.id);
  }
}
