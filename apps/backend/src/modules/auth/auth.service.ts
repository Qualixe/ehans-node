import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import type {
  AdminLoginChallenge,
  AdminLoginResponse,
  AdminUser,
  TwoFactorSetup,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { type LoginLimits, LoginLimiter } from './login-limiter.js';
import { DUMMY_PASSWORD_HASH, verifyPassword } from './password.js';
import { toAdminUser, type UserAccessRow } from './permissions.js';
import { newTotpSecret, otpauthUrl, verifyTotp } from './totp.js';

const SESSION_HOURS = 12;
const REMEMBER_DAYS = 30;
/** lastUsedAt is refreshed at most this often (avoids a write on every request). */
const TOUCH_INTERVAL_MS = 5 * 60_000;

const userAccessSelect = {
  id: true,
  name: true,
  email: true,
  isAdmin: true,
  role: true,
  permissions: true,
  totpEnabledAt: true,
  avatar: true,
} as const;

/** Two-step login: the code must follow the password within this time, in this many tries. */
const TICKET_MS = 5 * 60_000;
const TICKET_TRIES = 5;

export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export interface LoginInput {
  email: string;
  password: string;
  remember?: boolean;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** password checked, waiting for the authenticator code (ticket -> who) */
  private readonly tickets = new Map<
    string,
    { userId: string; email: string; remember: boolean; expires: number; tries: number }
  >();
  /** Fraud & security "Two-step login for staff" (pushed by SettingsService). */
  private twoFactorStaff = false;
  /** name shown in the authenticator app (the store name) */
  private issuer = 'Store admin';

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: LoginLimiter,
  ) {}

  /** Fraud & security sign-in limits, pushed by SettingsService (staff and customers). */
  configureLoginLimits(input: Partial<LoginLimits>): void {
    this.limiter.configure(input);
  }

  /** Pushed by SettingsService at start and after each save (settings depends on auth). */
  configureTwoFactor(input: { requiredForStaff?: boolean; issuer?: string }): void {
    if (input.requiredForStaff !== undefined) this.twoFactorStaff = input.requiredForStaff;
    if (input.issuer) this.issuer = input.issuer;
  }

  async login(input: LoginInput): Promise<AdminLoginResponse | AdminLoginChallenge> {
    const email = input.email.trim().toLowerCase();
    this.limiter.assertAllowed('admin', email, input.ipAddress);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { ...userAccessSelect, passwordHash: true, accessPaused: true },
    });
    // always run the hash so unknown emails take as long as wrong passwords
    const valid = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !valid || !user.isAdmin || !user.role) {
      this.limiter.fail('admin', email, input.ipAddress);
      await this.recordLogin(email, user?.id ?? null, false, input);
      this.logger.warn('admin login failed', { reason: user ? 'credentials' : 'unknown-email' });
      throw new UnauthorizedException('These credentials do not match our records.');
    }
    this.limiter.succeed('admin', email);
    if (user.accessPaused) {
      await this.recordLogin(email, user.id, false, input);
      this.logger.warn('admin login refused', { reason: 'paused', userId: user.id });
      throw new UnauthorizedException('Your access is paused. Ask the owner to switch it back on.');
    }
    if (user.totpEnabledAt) {
      // password right: now the authenticator code (no session until it is right too)
      this.sweepTickets();
      const ticket = randomBytes(32).toString('base64url');
      this.tickets.set(ticket, {
        userId: user.id,
        email,
        remember: !!input.remember,
        expires: Date.now() + TICKET_MS,
        tries: 0,
      });
      return { twoFactor: true, ticket };
    }
    return this.startSession(user, email, input);
  }

  /** Sign-in step 2: the authenticator code for a ticket from login(). */
  async loginTwoFactor(
    ticket: string,
    code: string,
    input: Omit<LoginInput, 'email' | 'password'>,
  ): Promise<AdminLoginResponse> {
    this.sweepTickets();
    const t = this.tickets.get(ticket);
    if (!t) throw new UnauthorizedException('The sign-in took too long. Please sign in again.');
    const user = await this.prisma.user.findUnique({
      where: { id: t.userId },
      select: { ...userAccessSelect, totpSecret: true, accessPaused: true },
    });
    const attempt = { ...input, email: t.email, password: '' };
    if (!user?.isAdmin || !user.role || user.accessPaused || !user.totpSecret) {
      this.tickets.delete(ticket);
      throw new UnauthorizedException('Please sign in again.');
    }
    if (!verifyTotp(user.totpSecret, code)) {
      t.tries += 1;
      if (t.tries >= TICKET_TRIES) {
        this.tickets.delete(ticket);
        this.limiter.fail('admin', t.email, input.ipAddress);
      }
      await this.recordLogin(t.email, user.id, false, attempt);
      this.logger.warn('admin two-step code wrong', { userId: user.id, tries: t.tries });
      throw new UnauthorizedException(
        t.tries >= TICKET_TRIES
          ? 'Too many wrong codes. Please sign in again.'
          : 'That code is not right. Check the app and try again.',
      );
    }
    this.tickets.delete(ticket);
    return this.startSession(user, t.email, { ...attempt, remember: t.remember });
  }

  private sweepTickets(): void {
    const now = Date.now();
    for (const [k, t] of this.tickets) if (t.expires < now) this.tickets.delete(k);
  }

  private async startSession(
    user: UserAccessRow,
    email: string,
    input: LoginInput,
  ): Promise<AdminLoginResponse> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + (input.remember ? REMEMBER_DAYS * 24 * 3600_000 : SESSION_HOURS * 3600_000),
    );
    const now = new Date();
    await this.prisma.$transaction([
      // housekeeping: drop this user's expired sessions
      this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: now } } }),
      this.prisma.session.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt,
          ipAddress: input.ipAddress?.slice(0, 45) ?? null,
          userAgent: input.userAgent?.slice(0, 500) ?? null,
        },
      }),
      this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: now } }),
    ]);
    await this.recordLogin(email, user.id, true, input);
    this.logger.log('admin signed in', { userId: user.id });
    return {
      token,
      expiresAt: expiresAt.toISOString(),
      user: toAdminUser(user, this.twoFactorStaff),
    };
  }

  /** The admin behind a session token, or null when the token is unknown, expired or revoked. */
  async authenticate(token: string): Promise<AdminUser | null> {
    if (!token || token.length > 200) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        expiresAt: true,
        lastUsedAt: true,
        user: { select: { ...userAccessSelect, accessPaused: true } },
      },
    });
    if (!session) return null;
    const now = Date.now();
    if (session.expiresAt.getTime() <= now) {
      await this.prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }
    const user: UserAccessRow = session.user;
    if (!user.isAdmin || !user.role || session.user.accessPaused) return null;
    if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.prisma.session
        .update({ where: { id: session.id }, data: { lastUsedAt: new Date(now) } })
        .catch(() => undefined);
    }
    return toAdminUser(user, this.twoFactorStaff);
  }

  // ---------------------------------------------------------------- two-step login setup

  /** A new key for the authenticator app (replaces an unconfirmed one; not on until confirmed). */
  async twoFactorSetup(admin: AdminUser): Promise<TwoFactorSetup> {
    if (admin.twoFactorEnabled) {
      throw new BadRequestException(['Two-step login is already on. Turn it off first.']);
    }
    const secret = newTotpSecret();
    await this.prisma.user.update({
      where: { id: admin.id },
      data: { totpSecret: secret, totpEnabledAt: null },
    });
    return { secret, otpauthUrl: otpauthUrl(secret, admin.email ?? admin.name, this.issuer) };
  }

  /** Turns it on once the app shows a right code for the new key. */
  async twoFactorConfirm(admin: AdminUser, code: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: admin.id },
      select: { totpSecret: true, totpEnabledAt: true },
    });
    if (!user?.totpSecret || user.totpEnabledAt) {
      throw new BadRequestException(['Start the setup again.']);
    }
    if (!verifyTotp(user.totpSecret, code)) {
      throw new BadRequestException(['That code is not right. Check the app and try again.']);
    }
    await this.prisma.user.update({ where: { id: admin.id }, data: { totpEnabledAt: new Date() } });
    this.logger.log('two-step login on', { userId: admin.id });
  }

  /** Turns it off with a current code (not for staff while the store requires it). */
  async twoFactorDisable(admin: AdminUser, code: string): Promise<void> {
    if (admin.role === 'staff' && this.twoFactorStaff) {
      throw new BadRequestException(['The store requires two-step login for staff.']);
    }
    const user = await this.prisma.user.findUnique({
      where: { id: admin.id },
      select: { totpSecret: true, totpEnabledAt: true },
    });
    if (!user?.totpSecret || !user.totpEnabledAt) return;
    if (!verifyTotp(user.totpSecret, code)) {
      throw new BadRequestException(['That code is not right. Check the app and try again.']);
    }
    await this.prisma.user.update({
      where: { id: admin.id },
      data: { totpSecret: null, totpEnabledAt: null },
    });
    this.logger.log('two-step login off', { userId: admin.id });
  }

  /** Owner, for a lost phone: the member sets it up again (asked at sign-in when required). */
  async twoFactorReset(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: null, totpEnabledAt: null },
    });
    this.logger.log('two-step login reset', { userId });
  }

  /**
   * When each admin last used the admin (their live sessions' last request; refreshed at most
   * every 5 minutes), for "Online" and "Last active" on the team pages.
   */
  async lastSeen(userIds: string[]): Promise<Map<string, Date>> {
    if (!userIds.length) return new Map();
    const rows = await this.prisma.session.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, expiresAt: { gt: new Date() } },
      _max: { lastUsedAt: true },
    });
    return new Map(
      rows.flatMap((r) => (r._max.lastUsedAt ? [[r.userId, r._max.lastUsedAt] as const] : [])),
    );
  }

  /** Staff sign-in history (Fraud & security). Never stores the password. */
  private async recordLogin(
    email: string,
    userId: string | null,
    success: boolean,
    input: LoginInput,
  ) {
    await this.prisma.adminLoginEvent
      .create({
        data: {
          email: email.slice(0, 254),
          userId,
          success,
          ipAddress: input.ipAddress?.slice(0, 45) ?? null,
          userAgent: input.userAgent?.slice(0, 500) ?? null,
        },
      })
      .catch(() => undefined);
  }

  /** Latest sign-in attempts with the staff name when known. */
  async loginHistory(limit = 20) {
    const rows = await this.prisma.adminLoginEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.userId).filter((id): id is string => !!id) } },
      select: { id: true, name: true, avatar: true },
    });
    return rows.map((r) => ({
      email: r.email,
      name: users.find((u) => u.id === r.userId)?.name ?? null,
      avatar: users.find((u) => u.id === r.userId)?.avatar ?? null,
      success: r.success,
      ipAddress: r.ipAddress,
      userAgent: r.userAgent,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  failedLoginsSince(since: Date): Promise<number> {
    return this.prisma.adminLoginEvent.count({
      where: { success: false, createdAt: { gte: since } },
    });
  }

  async logout(token: string): Promise<void> {
    if (!token) return;
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}
