import { describe, expect, it } from 'vitest';
import { gatewayNumber, parseBalance, parseSendReply } from './bulksmsbd.js';

describe('BulkSMSBD replies', () => {
  it('accepts response_code 202 (number or string)', () => {
    expect(parseSendReply(200, { response_code: 202, success_message: 'ok' })).toEqual({
      ok: true,
      code: 202,
      error: null,
    });
    expect(parseSendReply(200, { response_code: '202' }).ok).toBe(true);
  });

  it('explains known error codes and keeps unknown ones', () => {
    expect(parseSendReply(200, { response_code: 1007 })).toMatchObject({
      ok: false,
      code: 1007,
      error: expect.stringContaining('balance'),
    });
    expect(parseSendReply(200, { response_code: 1099, error_message: 'Odd' }).error).toBe('Odd');
    expect(parseSendReply(200, { response_code: 1098 }).error).toBe('BulkSMSBD error 1098.');
  });

  it('treats a non-JSON reply as a failure', () => {
    expect(parseSendReply(502, null)).toEqual({
      ok: false,
      code: null,
      error: 'Unexpected reply from BulkSMSBD (HTTP 502).',
    });
  });

  it('reads the balance', () => {
    expect(parseBalance({ response_code: 202, balance: 152.5 })).toBe(152.5);
    expect(parseBalance({ balance: '40.25' })).toBe(40.25);
    expect(parseBalance({ error: 'x' })).toBeNull();
  });

  it('formats phone numbers for the gateway', () => {
    expect(gatewayNumber('01712345678')).toBe('8801712345678');
    expect(gatewayNumber('+880 1712-345678')).toBe('8801712345678');
    expect(gatewayNumber('8801712345678')).toBe('8801712345678');
    expect(gatewayNumber('01212345678')).toBeNull();
    expect(gatewayNumber('12345')).toBeNull();
  });
});
