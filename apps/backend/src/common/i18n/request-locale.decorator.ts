import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { API_HEADERS } from '@rent/shared-config';
import type { AppLanguage } from '@rent/shared-types';
import { parseAppLanguage } from './backend-i18n.js';

export const RequestLocale = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AppLanguage => {
    const request = ctx.switchToHttp().getRequest<{
      headers?: Record<string, string | string[] | undefined>;
    }>();
    return parseAppLanguage(request.headers?.[API_HEADERS.locale]);
  },
);
