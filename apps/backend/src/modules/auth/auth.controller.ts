import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type {
  AuthSessionResponse,
  AuthSetupStatusResponse,
  AuthUserSummary,
} from '@rent/shared-types';
import { loginSchema, setupAdminSchema } from '@rent/shared-validation';
import { createZodDto } from 'nestjs-zod';
import { AuthService } from './auth.service.js';
import { type AuthenticatedRequest, CurrentUser } from './current-user.decorator.js';
import { Public } from './public.decorator.js';

class SetupAdminDto extends createZodDto(setupAdminSchema) {}
class LoginDto extends createZodDto(loginSchema) {}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Get('setup-status')
  getSetupStatus(): Promise<AuthSetupStatusResponse> {
    return this.authService.getSetupStatus();
  }

  @Public()
  @Post('setup-admin')
  setupAdmin(@Body() body: SetupAdminDto): Promise<AuthSessionResponse> {
    return this.authService.setupAdmin(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginDto): Promise<AuthSessionResponse> {
    return this.authService.login(body);
  }

  @Get('me')
  getMe(@CurrentUser() user: AuthUserSummary): { user: AuthUserSummary } {
    return { user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @CurrentUser() user: AuthUserSummary,
    @Req() request: AuthenticatedRequest,
  ): Promise<void> {
    if (request.sessionToken) {
      await this.authService.logout(request.sessionToken, user.id);
    }
  }
}
