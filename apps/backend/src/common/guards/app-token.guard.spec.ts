import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { API_HEADERS } from '@rent/shared-config';
import { resetBackendConfigForTests } from '../../config/env.js';
import { AppTokenGuard } from './app-token.guard.js';

function createMockContext(headers: Record<string, string | undefined>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as unknown as ExecutionContext;
}

describe('AppTokenGuard', () => {
  const originalToken = process.env.API_TOKEN;

  beforeEach(() => {
    resetBackendConfigForTests();
    process.env.API_TOKEN = 'test-secret-token-123';
  });

  afterEach(() => {
    resetBackendConfigForTests();
    if (originalToken === undefined) {
      delete process.env.API_TOKEN;
    } else {
      process.env.API_TOKEN = originalToken;
    }
  });

  it('allows requests with matching x-app-token header', () => {
    const guard = new AppTokenGuard();
    const ctx = createMockContext({ [API_HEADERS.appToken]: 'test-secret-token-123' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects requests missing x-app-token header', () => {
    const guard = new AppTokenGuard();
    const ctx = createMockContext({});
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('rejects requests with wrong x-app-token header', () => {
    const guard = new AppTokenGuard();
    const ctx = createMockContext({ [API_HEADERS.appToken]: 'wrong-token' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });
});
