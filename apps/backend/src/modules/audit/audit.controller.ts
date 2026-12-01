import { Controller, Get, Query } from '@nestjs/common';
import type { AuditLogRecord, PaginatedResult } from '@rent/shared-types';
import { auditLogQuerySchema } from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { Roles } from '../auth/roles.decorator.js';
import { AuditService } from './audit.service.js';

class AuditLogQueryDto extends createZodDto(auditLogQuerySchema) {}

@Controller('audit-logs')
@Roles('ADMIN', 'ACCOUNTANT')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  listLogs(@Query() query: AuditLogQueryDto): Promise<PaginatedResult<AuditLogRecord>> {
    return this.auditService.listLogs(query);
  }
}
