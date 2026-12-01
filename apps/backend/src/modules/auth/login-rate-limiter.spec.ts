import { HttpException, HttpStatus } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { resetBackendConfigForTests } from '../../config/env.js';
import { LoginRateLimiter } from './login-rate-limiter.js';

describe('LoginRateLimiter', () => {
  afterEach(() => {
    delete process.env.AUTH_MAX_FAILED_ATTEMPTS;
    delete process.env.AUTH_LOCKOUT_WINDOW_MS;
    resetBackendConfigForTests();
  });

  it('locks after configured consecutive failures and clears after success or window expiry', () => {
    process.env.AUTH_MAX_FAILED_ATTEMPTS = '3';
    process.env.AUTH_LOCKOUT_WINDOW_MS = '60000';
    resetBackendConfigForTests();

    const limiter = new LoginRateLimiter();
    const start = 1_000_000;

    limiter.assertNotLocked('Admin', start);
    expect(limiter.recordFailure('Admin', start)).toEqual({ locked: false, attempts: 1 });
    expect(limiter.recordFailure('admin', start + 100)).toEqual({ locked: false, attempts: 2 });
    expect(limiter.recordFailure('ADMIN', start + 200)).toEqual({ locked: true, attempts: 3 });

    try {
      limiter.assertNotLocked('admin', start + 1_000);
      expect.unreachable('Expected 429 lockout error');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    // Clears after cooldown window
    limiter.assertNotLocked('admin', start + 61_000);

    // Clears immediately on explicit clear()
    limiter.recordFailure('staff', start);
    limiter.clear('staff');
    limiter.assertNotLocked('staff', start + 100);
  });
});
