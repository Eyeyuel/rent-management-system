import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { API_HEADERS } from '@rent/shared-config';
import type { AppLanguage } from '@rent/shared-types';
import { parseAppLanguage } from './backend-i18n.js';

export const RequestLocale = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AppLanguage => {
    const request = ctx.switchToHttp().getRequest<{
      headers?: Record<string, string | string[] | undefined>;
      query?: Record<string, unknown>;
    }>();
    const queryLang =
      typeof request.query?.lang === 'string' && request.query.lang.trim()
        ? request.query.lang
        : undefined;
    return parseAppLanguage(queryLang ?? request.headers?.[API_HEADERS.locale]);
  },
);
