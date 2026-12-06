import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { AuthUserSummary, LeaseRecord, PaginatedResult } from '@rent/shared-types';
import {
  createLeaseSchema,
  leaseQuerySchema,
  renewLeaseSchema,
  terminateLeaseSchema,
  updateLeaseBillingSchema,
  updateLeaseLitigationSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { LeasesService } from './leases.service.js';

class LeaseQueryDto extends createZodDto(leaseQuerySchema) {}
class CreateLeaseDto extends createZodDto(createLeaseSchema) {}
class RenewLeaseDto extends createZodDto(renewLeaseSchema) {}
class TerminateLeaseDto extends createZodDto(terminateLeaseSchema) {}
class UpdateLeaseBillingDto extends createZodDto(updateLeaseBillingSchema) {}
class UpdateLeaseLitigationDto extends createZodDto(updateLeaseLitigationSchema) {}

@Controller('leases')
export class LeasesController {
  constructor(private readonly leasesService: LeasesService) {}

  @Get()
  listLeases(@Query() query: LeaseQueryDto): Promise<PaginatedResult<LeaseRecord>> {
    return this.leasesService.listLeases(query);
  }

  @Get(':id')
  getLeaseById(@Param('id') id: string): Promise<LeaseRecord> {
    return this.leasesService.getLeaseById(id);
  }

  @Post()
  @Roles('ADMIN', 'ACCOUNTANT', 'STAFF')
  createLease(
    @Body() body: CreateLeaseDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<LeaseRecord> {
    return this.leasesService.createLease(body, user.id);
  }

  @Put(':id/billing')
  @Roles('ADMIN', 'ACCOUNTANT', 'STAFF')
  updateLeaseBilling(
    @Param('id') id: string,
    @Body() body: UpdateLeaseBillingDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<LeaseRecord> {
    return this.leasesService.updateLeaseBilling(id, body, user.id);
  }

  @Patch(':id/litigation')
  @Roles('ADMIN', 'ACCOUNTANT')
  updateLeaseLitigation(
    @Param('id') id: string,
    @Body() body: UpdateLeaseLitigationDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<LeaseRecord> {
    return this.leasesService.updateLeaseLitigation(id, body, user.id);
  }

  @Post(':id/renew')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ACCOUNTANT', 'STAFF')
  renewLease(
    @Param('id') id: string,
    @Body() body: RenewLeaseDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<LeaseRecord> {
    return this.leasesService.renewLease(id, body, user.id);
  }

  @Post(':id/terminate')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ACCOUNTANT')
  terminateLease(
    @Param('id') id: string,
    @Body() body: TerminateLeaseDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<LeaseRecord> {
    return this.leasesService.terminateLease(id, body, user.id);
  }
}
