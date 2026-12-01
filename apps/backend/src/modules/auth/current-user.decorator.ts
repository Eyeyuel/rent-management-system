import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthUserSummary } from '@rent/shared-types';
import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: AuthUserSummary;
  sessionToken?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserSummary => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new Error('Authenticated user missing on request');
    }
    return request.user;
  },
);
