import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type {
  AuthUserSummary,
  BuildingDashboardOverview,
  BuildingRecord,
  PaginatedResult,
  RoomRecord,
} from '@rent/shared-types';
import {
  createBuildingSchema,
  createRoomSchema,
  roomQuerySchema,
  updateBuildingSchema,
  updateRoomSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { BuildingsService } from './buildings.service.js';

class CreateBuildingDto extends createZodDto(createBuildingSchema) {}
class UpdateBuildingDto extends createZodDto(updateBuildingSchema) {}
class CreateRoomDto extends createZodDto(createRoomSchema) {}
class UpdateRoomDto extends createZodDto(updateRoomSchema) {}
class RoomQueryDto extends createZodDto(roomQuerySchema) {}

@Controller()
export class BuildingsController {
  constructor(private readonly buildingsService: BuildingsService) {}

  @Get('buildings')
  listBuildings(): Promise<BuildingRecord[]> {
    return this.buildingsService.listBuildings();
  }

  @Post('buildings')
  @Roles('ADMIN', 'ACCOUNTANT')
  createBuilding(
    @Body() body: CreateBuildingDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<BuildingRecord> {
    return this.buildingsService.createBuilding(body, user.id);
  }

  @Patch('buildings/:id')
  @Roles('ADMIN', 'ACCOUNTANT')
  updateBuilding(
    @Param('id') id: string,
    @Body() body: UpdateBuildingDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<BuildingRecord> {
    return this.buildingsService.updateBuilding(id, body, user.id);
  }

  @Delete('buildings/:id')
  @Roles('ADMIN')
  archiveBuilding(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<{ archived: true }> {
    return this.buildingsService.archiveBuilding(id, user.id);
  }

  @Get('buildings/:id/dashboard')
  getBuildingDashboard(@Param('id') id: string): Promise<BuildingDashboardOverview> {
    return this.buildingsService.getBuildingDashboard(id);
  }

  @Get('rooms')
  listRooms(@Query() query: RoomQueryDto): Promise<PaginatedResult<RoomRecord>> {
    return this.buildingsService.listRooms(query);
  }

  @Post('rooms')
  @Roles('ADMIN', 'ACCOUNTANT')
  createRoom(
    @Body() body: CreateRoomDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RoomRecord> {
    return this.buildingsService.createRoom(body, user.id);
  }

  @Patch('rooms/:id')
  @Roles('ADMIN', 'ACCOUNTANT')
  updateRoom(
    @Param('id') id: string,
    @Body() body: UpdateRoomDto,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<RoomRecord> {
    return this.buildingsService.updateRoom(id, body, user.id);
  }

  @Delete('rooms/:id')
  @Roles('ADMIN')
  archiveRoom(
    @Param('id') id: string,
    @CurrentUser() user: AuthUserSummary,
  ): Promise<{ archived: true }> {
    return this.buildingsService.archiveRoom(id, user.id);
  }
}
