import type {
  BackupFileEntry,
  BackupResult,
  NotificationLogRecord,
  RestoreResult,
} from '@rent/shared-types';
import type { SendNotificationPreviewInput } from '@rent/shared-validation';
import { apiRequest } from './api-client.ts';

export const backupsService = {
  listBackups(): Promise<BackupFileEntry[]> {
    return apiRequest<BackupFileEntry[]>('/backups');
  },

  createBackup(targetDirectory?: string): Promise<BackupResult> {
    return apiRequest<BackupResult>('/backups', {
      method: 'POST',
      body: JSON.stringify({ targetDirectory }),
    });
  },

  restoreBackup(sourcePath: string): Promise<RestoreResult> {
    return apiRequest<RestoreResult>('/backups/restore', {
      method: 'POST',
      body: JSON.stringify({ sourcePath }),
    });
  },
};

export const notificationsService = {
  listLogs(): Promise<{ adapterMode: string; items: NotificationLogRecord[] }> {
    return apiRequest<{ adapterMode: string; items: NotificationLogRecord[] }>('/notifications');
  },

  sendPreview(input: SendNotificationPreviewInput): Promise<NotificationLogRecord> {
    return apiRequest<NotificationLogRecord>('/notifications/preview', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
