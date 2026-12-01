import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { getBackendConfig } from '../../config/env.js';

interface FailureRecord {
  count: number;
  windowStartMs: number;
  lockedUntilMs: number | null;
}

/**
 * In-memory sliding-window login failure tracker protecting local workstations
 * against credential guessing without leaking user existence.
 */
@Injectable()
export class LoginRateLimiter {
  private readonly failures = new Map<string, FailureRecord>();

  private normalizeKey(username: string): string {
    return username.trim().toLowerCase();
  }

  assertNotLocked(username: string, nowMs = Date.now()): void {
    const key = this.normalizeKey(username);
    if (!key) return;

    const record = this.failures.get(key);
    if (!record) return;

    if (record.lockedUntilMs !== null) {
      if (nowMs < record.lockedUntilMs) {
        const retrySeconds = Math.max(1, Math.ceil((record.lockedUntilMs - nowMs) / 1000));
        throw new HttpException(
          `Too many failed login attempts. Try again in ${retrySeconds}s.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      this.failures.delete(key);
      return;
    }

    const { authLockoutWindowMs } = getBackendConfig();
    if (nowMs - record.windowStartMs > authLockoutWindowMs) {
      this.failures.delete(key);
    }
  }

  recordFailure(username: string, nowMs = Date.now()): { locked: boolean; attempts: number } {
    const key = this.normalizeKey(username);
    if (!key) return { locked: false, attempts: 0 };

    const { authMaxFailedAttempts, authLockoutWindowMs } = getBackendConfig();
    const existing = this.failures.get(key);
    const withinWindow = existing && nowMs - existing.windowStartMs <= authLockoutWindowMs;

    const count = withinWindow ? existing.count + 1 : 1;
    const windowStartMs = withinWindow ? existing.windowStartMs : nowMs;
    const locked = count >= authMaxFailedAttempts;
    const lockedUntilMs = locked ? nowMs + authLockoutWindowMs : null;

    this.failures.set(key, {
      count,
      windowStartMs,
      lockedUntilMs,
    });

    return { locked, attempts: count };
  }

  clear(username: string): void {
    const key = this.normalizeKey(username);
    if (key) {
      this.failures.delete(key);
    }
  }

  clearAll(): void {
    this.failures.clear();
  }
}
