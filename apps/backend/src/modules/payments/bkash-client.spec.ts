import { describe, expect, it, vi } from 'vitest';
import { allowedReturnUrl } from '../orders/checkout.service.js';
import { bkashCompleted } from '../orders/order-payments.service.js';
import { bkashAmount, BkashClient, BkashError, bkashFailure } from './bkash-client.js';

const creds = {
  mode: 'sandbox' as const,
  username: 'u',
  password: 'p',
  appKey: 'k',
  appSecret: 's',
};
const reply = (body: object, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );

describe('BkashClient', () => {
  it('signs in once and reuses the token, with the app key on every call', async () => {
    // (url, init): the test reads the request sent with each call
    const fetchMock = vi.fn((url: string, _init?: RequestInit) =>
      url.endsWith('/token/grant')
        ? reply({ id_token: 'TOKEN', expires_in: 3600 })
        : reply({ statusCode: '0000', paymentID: 'PAY1', bkashURL: 'https://pay.example.com/x' }),
    );
    const api = new BkashClient(creds, fetchMock as unknown as typeof fetch);
    const p = await api.createPayment({
      amount: 1080,
      invoice: 'EH1',
      payer: '01700000000',
      callbackURL: 'https://shop.example.com/payments/bkash/callback',
    });
    await api.queryPayment('PAY1');
    expect(p).toEqual({ paymentID: 'PAY1', bkashURL: 'https://pay.example.com/x' });
    const urls = fetchMock.mock.calls.map((c) => c[0]);
    expect(urls.filter((u) => u.endsWith('/token/grant'))).toHaveLength(1);
    expect(urls[0]).toBe(
      'https://tokenized.sandbox.bka.sh/v1.2.0-beta/tokenized/checkout/token/grant',
    );
    const create = fetchMock.mock.calls[1]![1] as unknown as RequestInit;
    expect((create.headers as Record<string, string>)['X-APP-Key']).toBe('k');
    expect(JSON.parse(create.body as string)).toMatchObject({
      amount: '1080.00',
      intent: 'sale',
      merchantInvoiceNumber: 'EH1',
    });
  });

  it('turns bKash error codes into a readable error', async () => {
    const fetchMock = vi.fn((url: string) =>
      url.endsWith('/token/grant')
        ? reply({ id_token: 'T', expires_in: 3600 })
        : reply({ statusCode: '2023', statusMessage: 'Insufficient Balance' }),
    );
    const api = new BkashClient(creds, fetchMock as unknown as typeof fetch);
    const error = await api.executePayment('PAY1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BkashError);
    expect((error as BkashError).message).toBe('Insufficient Balance');
  });

  it('reports a failed sign-in', async () => {
    const api = new BkashClient(creds, (() =>
      reply(
        { statusCode: '2001', statusMessage: 'Invalid App Key' },
        401,
      )) as unknown as typeof fetch);
    await expect(api.grantToken()).rejects.toThrow('Invalid App Key');
  });
});

describe('bkash helpers', () => {
  it('formats amounts and reads failures', () => {
    expect(bkashAmount(80)).toBe('80.00');
    expect(bkashFailure(200, { statusCode: '0000' })).toBeNull();
    expect(bkashFailure(200, { errorCode: '9999', errorMessage: 'System error' })).toBe(
      'System error',
    );
    expect(bkashFailure(500, {})).toBe('bKash request failed (HTTP 500).');
  });

  it('only a completed payment of the exact total counts as paid', () => {
    expect(bkashCompleted({ transactionStatus: 'Completed', amount: '1080.00' }, 1080)).toBe(true);
    expect(bkashCompleted({ transactionStatus: 'Completed', amount: '1.00' }, 1080)).toBe(false);
    expect(bkashCompleted({ transactionStatus: 'Initiated', amount: '1080.00' }, 1080)).toBe(false);
  });

  it('accepts only our own callback page as the return URL', () => {
    const origins = ['https://shop.example.com'];
    expect(
      allowedReturnUrl('https://shop.example.com/payments/bkash/callback', origins, true),
    ).toBe(true);
    expect(
      allowedReturnUrl('https://evil.example.com/payments/bkash/callback', origins, true),
    ).toBe(false);
    expect(allowedReturnUrl('https://shop.example.com/other', origins, true)).toBe(false);
    expect(allowedReturnUrl('http://localhost:3100/payments/bkash/callback', origins, true)).toBe(
      false,
    );
    expect(allowedReturnUrl('http://localhost:3100/payments/bkash/callback', origins, false)).toBe(
      true,
    );
    expect(allowedReturnUrl('javascript:alert(1)', origins, false)).toBe(false);
  });
});
