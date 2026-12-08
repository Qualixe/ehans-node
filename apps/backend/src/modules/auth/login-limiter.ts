import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { DEFAULT_SECURITY, LOGIN_LIMIT_BOUNDS } from '@ehans/shared';

export interface LoginLimits {
  /** wrong passwords for one account before it is locked */
  loginMaxAttempts: number;
  /** lock length in minutes (also the window wrong tries are counted in) */
  loginLockMinutes: number;
  /** wrong passwords from one network across all accounts before it is locked (0 = off) */
  loginIpMax: number;
}

/** who is signing in: staff (by email) and customers (by mobile number) are counted apart */
export type LoginScope = 'admin' | 'customer';

interface Entry {
  count: number;
  /** wrong tries older than this are forgotten */
  windowEnd: number;
  /** locked until this time (0 = not locked) */
  lockedUntil: number;
}

const MAX_ENTRIES = 20_000;

const clamp = (v: number, b: { min: number; max: number }, fallback: number) =>
  Number.isFinite(v) ? Math.min(b.max, Math.max(b.min, Math.floor(v))) : fallback;

/**
 * Sign-in lockout for staff and customers, set in Fraud & security (pushed by SettingsService
 * through AuthService.configureLoginLimits). In memory: the modular monolith runs one API
 * instance, so a restart forgets the counts. A right password clears the account's count,
 * never the network's (one good account must not reset the count for guessing others).
 */
@Injectable()
export class LoginLimiter {
  private limits: LoginLimits = {
    loginMaxAttempts: DEFAULT_SECURITY.loginMaxAttempts,
    loginLockMinutes: DEFAULT_SECURITY.loginLockMinutes,
    loginIpMax: DEFAULT_SECURITY.loginIpMax,
  };
  private readonly entries = new Map<string, Entry>();

  /** the clock (tests replace it) */
  now: () => number = Date.now;

  configure(input: Partial<LoginLimits>): void {
    const d = this.limits;
    this.limits = {
      loginMaxAttempts: clamp(
        input.loginMaxAttempts ?? d.loginMaxAttempts,
        LOGIN_LIMIT_BOUNDS.maxAttempts,
        d.loginMaxAttempts,
      ),
      loginLockMinutes: clamp(
        input.loginLockMinutes ?? d.loginLockMinutes,
        LOGIN_LIMIT_BOUNDS.lockMinutes,
        d.loginLockMinutes,
      ),
      loginIpMax: clamp(input.loginIpMax ?? d.loginIpMax, LOGIN_LIMIT_BOUNDS.ipMax, d.loginIpMax),
    };
  }

  current(): LoginLimits {
    return { ...this.limits };
  }

  /** Seconds until this account / network may try again, or 0 when allowed. */
  retryAfter(scope: LoginScope, account: string, ip?: string | null): number {
    const now = this.now();
    const waits = [this.lockLeft(accountKey(scope, account), now)];
    if (ip && this.limits.loginIpMax > 0) waits.push(this.lockLeft(ipKey(scope, ip), now));
    return Math.max(...waits);
  }

  /** Throws 429 when locked. */
  assertAllowed(scope: LoginScope, account: string, ip?: string | null): void {
    const wait = this.retryAfter(scope, account, ip);
    if (wait > 0) throw tooManyAttempts(wait);
  }

  /** A wrong password (or too many wrong two-step codes). */
  fail(scope: LoginScope, account: string, ip?: string | null): void {
    this.count(accountKey(scope, account), this.limits.loginMaxAttempts);
    if (ip && this.limits.loginIpMax > 0) this.count(ipKey(scope, ip), this.limits.loginIpMax);
  }

  /** The right password: the account starts again (the network's count stays). */
  succeed(scope: LoginScope, account: string): void {
    this.entries.delete(accountKey(scope, account));
  }

  private lockLeft(key: string, now: number): number {
    const e = this.entries.get(key);
    return e && e.lockedUntil > now ? Math.ceil((e.lockedUntil - now) / 1000) : 0;
  }

  private count(key: string, max: number): void {
    const now = this.now();
    const lockMs = this.limits.loginLockMinutes * 60_000;
    let e = this.entries.get(key);
    if (!e || (e.windowEnd <= now && e.lockedUntil <= now)) {
      e = { count: 0, windowEnd: now + lockMs, lockedUntil: 0 };
      this.entries.set(key, e);
    }
    e.count++;
    if (e.count >= max) {
      e.lockedUntil = now + lockMs;
      // after the lock, the count starts again
      e.count = 0;
      e.windowEnd = e.lockedUntil;
    }
    if (this.entries.size > MAX_ENTRIES) this.prune(now);
  }

  private prune(now: number): void {
    for (const [k, e] of this.entries) {
      if (e.windowEnd <= now && e.lockedUntil <= now) this.entries.delete(k);
    }
  }
}

const accountKey = (scope: LoginScope, account: string) => `${scope}:a:${account}`;
const ipKey = (scope: LoginScope, ip: string) => `${scope}:ip:${ip}`;

/** "in 45 seconds" / "in 15 minutes" */
export function waitText(seconds: number): string {
  if (seconds < 90) return `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 90 ? `${minutes} minutes` : `${Math.ceil(minutes / 60)} hours`;
}

export const tooManyAttempts = (seconds: number) =>
  new HttpException(
    `Too many login attempts. Please try again in ${waitText(seconds)}.`,
    HttpStatus.TOO_MANY_REQUESTS,
  );
