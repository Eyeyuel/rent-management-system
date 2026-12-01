import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginRateLimiter } from './login-rate-limiter.js';
import { SessionAuthGuard } from './session-auth.guard.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, LoginRateLimiter, SessionAuthGuard],
  exports: [AuthService, LoginRateLimiter, SessionAuthGuard],
})
export class AuthModule {}
