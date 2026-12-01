import { constants, generateKeyPairSync, privateDecrypt, publicEncrypt, verify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { allowedReturnUrl } from '../orders/checkout.service.js';
import { NagadClient, nagadCompleted, nagadDateTime, pem } from './nagad-client.js';
import { SslcommerzClient, sslcommerzCompleted } from './sslcommerz-client.js';

const keyPair = () =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
/** "-----BEGIN…-----\nBODY\n-----END…-----" → just the base64 body, as merchants often paste it */
const body = (k: string) => k.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
const json = (data: object) =>
  Promise.resolve(
    new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }),
  );

describe('Nagad', () => {
  it('wraps a bare key body as PEM', () => {
    expect(pem('QUJD', 'PUBLIC')).toBe(
      '-----BEGIN PUBLIC KEY-----\nQUJD\n-----END PUBLIC KEY-----',
    );
    expect(nagadDateTime(new Date('2026-12-01T04:30:15Z'))).toBe('20261201103015');
  });

  it('signs and encrypts the initialize call, reads the reply, then completes', async () => {
    const merchant = keyPair();
    const nagad = keyPair();
    const calls: { url: string; body: Record<string, string> }[] = [];
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      const sent = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<
        string,
        string
      >;
      calls.push({ url, body: sent });
      if (url.includes('/check-out/initialize/')) {
        // Nagad reads our data with its private key, checks our signature, answers encrypted for us
        const plain = privateDecrypt(
          { key: nagad.privateKey, padding: constants.RSA_PKCS1_PADDING },
          Buffer.from(sent.sensitiveData!, 'base64'),
        ).toString();
        expect(
          verify(
            'sha256',
            Buffer.from(plain),
            merchant.publicKey,
            Buffer.from(sent.signature!, 'base64'),
          ),
        ).toBe(true);
        const { challenge } = JSON.parse(plain) as { challenge: string };
        const reply = publicEncrypt(
          { key: merchant.publicKey, padding: constants.RSA_PKCS1_PADDING },
          Buffer.from(JSON.stringify({ paymentReferenceId: 'REF1', challenge })),
        ).toString('base64');
        return json({ sensitiveData: reply, signature: 'x' });
      }
      return json({ status: 'Success', callBackUrl: 'https://pay.example.com/nagad' });
    });
    const api = new NagadClient(
      {
        mode: 'sandbox',
        merchantId: 'M1',
        merchantNumber: '01700000000',
        privateKey: body(merchant.privateKey),
        publicKey: body(nagad.publicKey),
      },
      fetchMock as unknown as typeof fetch,
    );
    const r = await api.createPayment({
      orderId: 'EH261201ABCDE',
      amount: 540,
      callbackURL: 'https://shop.example.com/payments/nagad/callback',
      ip: '203.0.113.5',
    });
    expect(r).toEqual({ paymentRefId: 'REF1', url: 'https://pay.example.com/nagad' });
    expect(calls[1]!.url).toContain('/check-out/complete/REF1');
    const order = JSON.parse(
      privateDecrypt(
        { key: nagad.privateKey, padding: constants.RSA_PKCS1_PADDING },
        Buffer.from(calls[1]!.body.sensitiveData!, 'base64'),
      ).toString(),
    ) as Record<string, string>;
    expect(order).toMatchObject({
      orderId: 'EH261201ABCDE',
      amount: '540.00',
      currencyCode: '050',
    });
  });

  it('counts only a successful payment of exactly the amount asked', () => {
    expect(nagadCompleted({ status: 'Success', amount: '540.00' }, 540)).toBe(true);
    expect(nagadCompleted({ status: 'Success', amount: '1.00' }, 540)).toBe(false);
    expect(nagadCompleted({ status: 'Aborted', amount: '540.00' }, 540)).toBe(false);
  });
});

describe('SSLCommerz', () => {
  it('starts a session with our order number and return links', async () => {
    let sent = new URLSearchParams();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      sent = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
      return json({
        status: 'SUCCESS',
        GatewayPageURL: 'https://pay.example.com/ssl',
        sessionkey: 'S1',
      });
    });
    const api = new SslcommerzClient(
      { mode: 'sandbox', storeId: 'store', storePassword: 'pw' },
      fetchMock as unknown as typeof fetch,
    );
    const r = await api.createSession({
      tranId: 'EH261201ABCDE',
      amount: 810,
      returnUrl: 'https://shop.example.com/payments/sslcommerz/callback',
      customer: {
        name: 'Rina',
        phone: '01700000000',
        email: null,
        address: 'Road 1',
        city: 'Dhaka',
      },
      product: 'Mouse trap',
    });
    expect(r).toEqual({ sessionKey: 'S1', url: 'https://pay.example.com/ssl' });
    expect(sent.get('total_amount')).toBe('810.00');
    expect(sent.get('tran_id')).toBe('EH261201ABCDE');
    expect(sent.get('success_url')).toBe(
      'https://shop.example.com/payments/sslcommerz/callback?result=success',
    );
  });

  it('counts only a valid payment of the amount asked for this order', () => {
    const ok = { status: 'VALID', tran_id: 'EH1', amount: '810.00', currency: 'BDT' };
    expect(sslcommerzCompleted(ok, 810, 'EH1')).toBe(true);
    expect(sslcommerzCompleted(ok, 1080, 'EH1')).toBe(false);
    expect(sslcommerzCompleted(ok, 810, 'EH2')).toBe(false);
    expect(sslcommerzCompleted({ ...ok, status: 'FAILED' }, 810, 'EH1')).toBe(false);
  });
});

describe('return links', () => {
  it('only accept our own callback page for the chosen gateway', () => {
    const origins = ['https://shop.example.com'];
    expect(
      allowedReturnUrl('https://shop.example.com/payments/nagad/callback', origins, true, 'nagad'),
    ).toBe(true);
    expect(
      allowedReturnUrl('https://shop.example.com/payments/bkash/callback', origins, true, 'nagad'),
    ).toBe(false);
    expect(
      allowedReturnUrl(
        'https://evil.example.com/payments/sslcommerz/callback',
        origins,
        true,
        'sslcommerz',
      ),
    ).toBe(false);
  });
});
