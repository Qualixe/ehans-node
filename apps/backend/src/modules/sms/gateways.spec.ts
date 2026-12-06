import { describe, expect, it } from 'vitest';
import {
  gatewayComplete,
  readAlpha,
  readGreenweb,
  readMimsms,
  readReve,
  readSsl,
  readTwilio,
} from './gateways.js';

describe('SMS gateway replies', () => {
  it('Alpha SMS: error 0 = sent, else its message', () => {
    expect(
      readAlpha({ error: 0, msg: 'Request successfully submitted', data: { request_id: 1 } }).ok,
    ).toBe(true);
    const r = readAlpha({ error: 405, msg: 'Authorization required' });
    expect(r).toMatchObject({ ok: false, code: 405 });
    expect(r.error).toContain('Authorization required');
  });

  it('SSL Wireless: status SUCCESS = sent', () => {
    expect(readSsl({ status: 'SUCCESS', status_code: 200, error_message: '' }).ok).toBe(true);
    expect(
      readSsl({ status: 'FAILED', status_code: 4001, error_message: 'Unauthorized' }),
    ).toMatchObject({
      ok: false,
      code: 4001,
      error: 'SSL Wireless: Unauthorized',
    });
  });

  it('Green Web: a row with status SENT = sent', () => {
    expect(
      readGreenweb([{ to: '8801712345678', status: 'SENT', statusmsg: 'SMS Sent Successfully' }])
        .ok,
    ).toBe(true);
    expect(readGreenweb([{ status: 'FAILED', statusmsg: 'Invalid Token' }]).error).toBe(
      'Green Web: Invalid Token',
    );
  });

  it('MiM SMS: statusCode 200 = sent', () => {
    expect(readMimsms({ statusCode: '200', status: 'Success', trxnId: 'x' }).ok).toBe(true);
    expect(
      readMimsms({ statusCode: '208', status: 'Failed', responseResult: 'Invalid Sender' }).error,
    ).toBe('MiM SMS: Invalid Sender');
  });

  it('REVE: Status 0 = accepted', () => {
    expect(readReve({ Status: '0', Text: 'ACCEPTD', Message_ID: '444' }).ok).toBe(true);
    expect(readReve({ Status: '109', Text: 'Invalid user' })).toMatchObject({
      ok: false,
      code: 109,
    });
  });

  it('Twilio: 2xx with a sid = queued', () => {
    expect(readTwilio(201, { sid: 'SM123', status: 'queued' }).ok).toBe(true);
    expect(
      readTwilio(400, { code: 21211, message: "The 'To' number is not valid." }),
    ).toMatchObject({
      ok: false,
      code: 21211,
    });
  });

  it('a gateway is complete only with its required fields', () => {
    expect(gatewayComplete('alpha', { apiKey: 'k' })).toBe(true);
    expect(gatewayComplete('mimsms', { username: 'u', apiKey: 'k' })).toBe(false);
    expect(gatewayComplete('reve', { apiKey: 'k', secretKey: 's', callerId: ' ' })).toBe(false);
  });
});
