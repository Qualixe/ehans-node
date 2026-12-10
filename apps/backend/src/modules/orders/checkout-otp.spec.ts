import { DEFAULT_SECURITY } from '@ehans/shared';
import { describe, expect, it, vi } from 'vitest';
import type { SettingsService } from '../settings/settings.service.js';
import type { SmsService } from '../sms/sms.service.js';
import { CheckoutOtpService } from './checkout-otp.service.js';

/** The message a Nest exception sends back (they carry it in the response body). */
const said = (fn: () => void): string => {
  try {
    fn();
  } catch (error) {
    const body = (error as { getResponse?: () => unknown }).getResponse?.() as
      { message?: string | string[] } | undefined;
    return String(body?.message ?? (error as Error).message);
  }
  return 'no error';
};

const make = (otp = true, ready = true, otpAbove = 0) => {
  let sentCode = '';
  const sendOtp = vi.fn().mockImplementation((_phone: string, code: string) => {
    sentCode = code;
    return Promise.resolve({ ok: true, error: null });
  });
  const sms = { ready: vi.fn().mockResolvedValue(ready), sendOtp } as unknown as SmsService;
  const settings = {
    security: vi.fn().mockResolvedValue({ ...DEFAULT_SECURITY, otp, otpAbove }),
  } as unknown as SettingsService;
  return { service: new CheckoutOtpService(settings, sms), code: () => sentCode, sendOtp };
};

describe('CheckoutOtpService', () => {
  it('is only required when the rule is on and SMS can be sent', async () => {
    await expect(make(true, true).service.required(500, 0)).resolves.toBe(true);
    await expect(make(false, true).service.required(500, 0)).resolves.toBe(false);
    await expect(make(true, false).service.required(500, 0)).resolves.toBe(false);
  });

  it("asks above the amount: this order plus the number's open orders", async () => {
    const { service } = make(false, true, 10_000);
    await expect(service.required(9_999, 0)).resolves.toBe(false);
    await expect(service.required(10_000, 0)).resolves.toBe(true);
    // several smaller orders add up
    await expect(service.required(3_000, 7_000)).resolves.toBe(true);
    await expect(service.required(3_000, 6_000)).resolves.toBe(false);
    // never when SMS can't be sent
    await expect(make(false, false, 10_000).service.required(50_000, 0)).resolves.toBe(false);
  });

  it('sends codes when only the amount rule is on', async () => {
    const { service, code } = make(false, true, 10_000);
    await service.send('01712345678', '1.1.1.1');
    expect(code()).toMatch(/^\d{6}$/);
  });

  it('refuses to send when both rules are off', async () => {
    const { service } = make(false, true, 0);
    await expect(service.send('01712345678', '1.1.1.1')).rejects.toThrow();
  });

  it('accepts the code texted to the phone, once, then remembers the number', async () => {
    const { service, code } = make();
    await service.send('01712345678', '1.1.1.1');
    expect(code()).toMatch(/^\d{6}$/);
    expect(() => service.assertVerified('01712345678', code())).not.toThrow();
    // confirmed for a while: a retry after a failed payment needs no new code
    expect(() => service.assertVerified('01712345678', null)).not.toThrow();
  });

  it('refuses a wrong code, a missing code and another phone', async () => {
    const { service, code } = make();
    await service.send('01712345678', '1.1.1.1');
    const wrong = code() === '000000' ? '111111' : '000000';
    expect(said(() => service.assertVerified('01712345678', wrong))).toMatch(/not right/);
    expect(said(() => service.assertVerified('01800000000', code()))).toMatch(/Send code/);
  });

  it('drops the code after five wrong tries', async () => {
    const { service, code } = make();
    await service.send('01712345678', '1.1.1.1');
    const wrong = code() === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) {
      expect(said(() => service.assertVerified('01712345678', wrong))).toMatch(/not right/);
    }
    expect(said(() => service.assertVerified('01712345678', wrong))).toMatch(/Too many/);
    expect(said(() => service.assertVerified('01712345678', code()))).toMatch(/Send code/);
  });

  it('makes the shopper wait a minute before another code', async () => {
    const { service, sendOtp } = make();
    await service.send('01712345678', '1.1.1.1');
    await expect(service.send('01712345678', '1.1.1.1')).rejects.toThrow(/wait/);
    expect(sendOtp).toHaveBeenCalledTimes(1);
  });
});
