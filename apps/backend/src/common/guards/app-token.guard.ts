import crypto from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { API_HEADERS } from '@rent/shared-config';
import type { Request } from 'express';
import { getBackendConfig } from '../../config/env.js';

function timingSafeMatch(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

@Injectable()
export class AppTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const rawHeader = request.headers[API_HEADERS.appToken];
    const token = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (!token || !timingSafeMatch(getBackendConfig().apiToken, token)) {
      throw new UnauthorizedException('Missing or invalid application token');
    }

    return true;
  }
}
