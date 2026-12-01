import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type {
  AuthUserSummary,
  BackupFileEntry,
  BackupResult,
  RestoreResult,
} from '@rent/shared-types';
import { createBackupSchema, restoreBackupSchema } from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { BackupService } from './backup.service.js';

class CreateBackupDto extends createZodDto(createBackupSchema) {}
class RestoreBackupDto extends createZodDto(restoreBackupSchema) {}

@Controller('backups')
@Roles('ADMIN')
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  @Get()
  listBackups(): Promise<BackupFileEntry[]> {
    return this.backupService.listBackups();
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  createBackup(
    @Body() body: CreateBackupDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<BackupResult> {
    return this.backupService.createBackup(body.targetDirectory, user.id);
  }

  @Post('restore')
  @HttpCode(HttpStatus.OK)
  restoreBackup(
    @Body() body: RestoreBackupDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RestoreResult> {
    return this.backupService.restoreBackup(body.sourcePath, user.id);
  }
}
