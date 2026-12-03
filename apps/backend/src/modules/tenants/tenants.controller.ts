import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type {
  AuthUserSummary,
  PaginatedResult,
  TenantDocumentRecord,
  TenantRecord,
} from '@rent/shared-types';
import {
  createTenantSchema,
  paginationQuerySchema,
  updateTenantSchema,
  uploadTenantDocumentSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { TenantsService } from './tenants.service.js';

class PaginationQueryDto extends createZodDto(paginationQuerySchema) {}
class CreateTenantDto extends createZodDto(createTenantSchema) {}
class UpdateTenantDto extends createZodDto(updateTenantSchema) {}
class UploadTenantDocumentDto extends createZodDto(uploadTenantDocumentSchema) {}

@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get()
  listTenants(@Query() query: PaginationQueryDto): Promise<PaginatedResult<TenantRecord>> {
    return this.tenantsService.listTenants(query);
  }

  @Post()
  createTenant(
    @Body() body: CreateTenantDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<TenantRecord> {
    return this.tenantsService.createTenant(body, user.id);
  }

  @Patch(':id')
  updateTenant(
    @Param('id') id: string,
    @Body() body: UpdateTenantDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<TenantRecord> {
    return this.tenantsService.updateTenant(id, body, user.id);
  }

  @Delete(':id')
  @Roles('ADMIN', 'ACCOUNTANT')
  archiveTenant(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<{ archived: true }> {
    return this.tenantsService.archiveTenant(id, user.id);
  }

  @Get(':id/documents')
  listDocuments(@Param('id') id: string): Promise<TenantDocumentRecord[]> {
    return this.tenantsService.listDocuments(id);
  }

  @Post(':id/documents')
  uploadDocument(
    @Param('id') id: string,
    @Body() body: UploadTenantDocumentDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<TenantDocumentRecord> {
    return this.tenantsService.uploadDocument(id, body, user.id);
  }

  @Delete(':id/documents/:docId')
  deleteDocument(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<{ deleted: true }> {
    return this.tenantsService.deleteDocument(id, docId, user.id);
  }
}
