import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { type CheckoutOtpSent, otpByAmount } from '@ehans/shared';
import { SettingsService } from '../settings/settings.service.js';
import { SmsService } from '../sms/sms.service.js';

const CODE_MS = 10 * 60_000;
/** after a right code the number stays confirmed this long (a failed payment can retry) */
const VERIFIED_MS = 30 * 60_000;
const RESEND_SECONDS = 60;
const MAX_TRIES = 5;
const PER_PHONE_HOUR = 4;
const PER_NETWORK_HOUR = 10;

const hash = (code: string) => createHash('sha256').update(code).digest();

/**
 * Fraud & security "OTP check on checkout": a 6-digit code by SMS that the shopper types before
 * the order is placed. Kept in memory (one API process, codes live 10 minutes); only a hash of
 * each code is held, and the SMS log shows it hidden.
 */
@Injectable()
export class CheckoutOtpService {
  private readonly logger = new Logger(CheckoutOtpService.name);
  private readonly codes = new Map<string, { hash: Buffer; expires: number; tries: number }>();
  private readonly verified = new Map<string, number>();
  private readonly sent = new Map<string, number[]>();

  constructor(
    private readonly settings: SettingsService,
    private readonly sms: SmsService,
  ) {}

  /**
   * Whether this order must be confirmed with a code: "OTP check on checkout" is on for every
   * order, or the amount rule is reached (this order's products total + the number's open
   * orders, `otpByAmount()`). Never when SMS can't actually be sent.
   */
  async required(orderValue: number, openValue: number): Promise<boolean> {
    const rules = await this.settings.security();
    if (!rules.otp && !otpByAmount(rules.otpAbove, orderValue, openValue)) return false;
    return this.sms.ready();
  }

  /** Either OTP rule is switched on and SMS can be sent (a code may be asked for). */
  private async enabled(): Promise<boolean> {
    const rules = await this.settings.security();
    return (rules.otp || rules.otpAbove > 0) && (await this.sms.ready());
  }

  async send(phone: string, ip: string | undefined): Promise<CheckoutOtpSent> {
    if (!(await this.enabled())) {
      throw new BadRequestException(['No code is needed. Please place the order.']);
    }
    this.sweep();
    const now = Date.now();
    const last = this.recent(`p:${phone}`).at(-1);
    if (last && now - last < RESEND_SECONDS * 1000) {
      const wait = Math.ceil((RESEND_SECONDS * 1000 - (now - last)) / 1000);
      throw new HttpException(
        `Please wait ${wait} seconds before asking for a new code.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (
      this.recent(`p:${phone}`).length >= PER_PHONE_HOUR ||
      this.recent(`n:${ip ?? 'unknown'}`).length >= PER_NETWORK_HOUR
    ) {
      throw new HttpException(
        'Too many codes asked for. Please try again in an hour or call us to order.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const result = await this.sms.sendOtp(phone, code);
    if (!result.ok) {
      this.logger.warn('checkout otp not sent', { error: result.error });
      throw new BadRequestException(['We could not send the code. Please try again or call us.']);
    }
    this.codes.set(phone, { hash: hash(code), expires: now + CODE_MS, tries: 0 });
    this.mark(`p:${phone}`, now);
    this.mark(`n:${ip ?? 'unknown'}`, now);
    return { retryAfter: RESEND_SECONDS };
  }

  /** Throws unless `phone` was confirmed with a right code (checked when the order is placed). */
  assertVerified(phone: string, code: string | null | undefined): void {
    this.sweep();
    const until = this.verified.get(phone);
    if (until && until > Date.now()) return;
    const entry = this.codes.get(phone);
    const clean = (code ?? '').replace(/\s/g, '');
    if (!entry) {
      throw new BadRequestException(['Tap "Send code" and type the code we text to your phone.']);
    }
    if (!/^\d{6}$/.test(clean) || !timingSafeEqual(entry.hash, hash(clean))) {
      entry.tries += 1;
      if (entry.tries >= MAX_TRIES) this.codes.delete(phone);
      throw new BadRequestException([
        entry.tries >= MAX_TRIES
          ? 'Too many wrong codes. Please ask for a new code.'
          : 'That code is not right. Please check the SMS.',
      ]);
    }
    this.codes.delete(phone);
    this.verified.set(phone, Date.now() + VERIFIED_MS);
  }

  private recent(key: string): number[] {
    const hourAgo = Date.now() - 3600_000;
    const list = (this.sent.get(key) ?? []).filter((t) => t > hourAgo);
    this.sent.set(key, list);
    return list;
  }

  private mark(key: string, at: number): void {
    this.sent.set(key, [...this.recent(key), at]);
  }

  private sweep(): void {
    const now = Date.now();
    for (const [k, v] of this.codes) if (v.expires < now) this.codes.delete(k);
    for (const [k, v] of this.verified) if (v < now) this.verified.delete(k);
  }
}
