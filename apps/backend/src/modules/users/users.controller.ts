import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import type { AuthUserSummary, UserRecord } from '@rent/shared-types';
import {
  createUserSchema,
  resetUserPasswordSchema,
  updateUserSchema,
} from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { UsersService } from './users.service.js';

class CreateUserDto extends createZodDto(createUserSchema) {}
class UpdateUserDto extends createZodDto(updateUserSchema) {}
class ResetUserPasswordDto extends createZodDto(resetUserPasswordSchema) {}

@Controller('users')
@Roles('ADMIN')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  listUsers(): Promise<UserRecord[]> {
    return this.usersService.listUsers();
  }

  @Post()
  createUser(
    @Body() body: CreateUserDto,
    @CurrentUser() actor: AuthUserSummary,
  ): Promise<UserRecord> {
    return this.usersService.createUser(body, actor.id);
  }

  @Patch(':id')
  updateUser(
    @Param('id') id: string,
    @Body() body: UpdateUserDto,
    @CurrentUser() actor: AuthUserSummary,
  ): Promise<UserRecord> {
    return this.usersService.updateUser(id, body, actor.id);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Param('id') id: string,
    @Body() body: ResetUserPasswordDto,
    @CurrentUser() actor: AuthUserSummary,
  ): Promise<{ revokedSessions: number }> {
    return this.usersService.resetPassword(id, body, actor.id);
  }

  @Post(':id/revoke-sessions')
  @HttpCode(HttpStatus.OK)
  revokeSessions(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUserSummary,
  ): Promise<{ revokedSessions: number }> {
    return this.usersService.revokeSessions(id, actor.id);
  }
}
