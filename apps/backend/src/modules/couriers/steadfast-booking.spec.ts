import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../config/env.schema.js';
import type { SettingsService } from '../settings/settings.service.js';
import { CourierService, type ParcelRequest } from './courier.service.js';

/** Books one Steadfast parcel against a stubbed fetch and returns the JSON body sent. */
async function sent(parcel: Partial<ParcelRequest>) {
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({ status: 200, consignment: { consignment_id: 77, tracking_code: 'T1' } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  );
  vi.stubGlobal('fetch', fetchMock);
  const settings = { get: vi.fn(async (_k: string, d: object) => d), set: vi.fn() };
  const env: Partial<Record<keyof Env, unknown>> = {
    STEADFAST_API_KEY: 'api',
    STEADFAST_SECRET_KEY: 'secret',
  };
  const service = new CourierService(
    { get: vi.fn((k: keyof Env) => env[k]) } as unknown as ConfigService<Env, true>,
    settings as unknown as SettingsService,
  );
  await service.view(); // loads the keys
  const booking = await service.book('steadfast', {
    invoice: 'EH1001',
    name: 'Rahim',
    phone: '01711111111',
    address: 'House 1, Road 2, Dhaka',
    cod: 1250,
    itemDescription: 'Belt x2',
    quantity: 2,
    ...parcel,
  });
  expect(booking.consignmentId).toBe('77');
  const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

afterEach(() => vi.unstubAllGlobals());

describe('Steadfast booking', () => {
  it('reports a deleted parcel (no delivery status in the answer) as not_found', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ status: 200 }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );
    const env: Partial<Record<keyof Env, unknown>> = {
      STEADFAST_API_KEY: 'api',
      STEADFAST_SECRET_KEY: 'secret',
    };
    const service = new CourierService(
      { get: vi.fn((k: keyof Env) => env[k]) } as unknown as ConfigService<Env, true>,
      {
        get: vi.fn(async (_k: string, d: object) => d),
        set: vi.fn(),
      } as unknown as SettingsService,
    );
    await service.view();
    await expect(service.status('steadfast', '333200723')).resolves.toBe('not_found');
  });

  it('sends the customer, address, COD, items and the extra contact details', async () => {
    const body = await sent({
      altPhone: '01822222222',
      email: 'rahim@example.com',
      note: 'Call first',
    });
    expect(body).toMatchObject({
      invoice: 'EH1001',
      recipient_name: 'Rahim',
      recipient_phone: '01711111111',
      alternative_phone: '01822222222',
      recipient_email: 'rahim@example.com',
      recipient_address: 'House 1, Road 2, Dhaka',
      cod_amount: 1250,
      item_description: 'Belt x2',
      // two pieces, one packet
      total_lot: 1,
      note: 'Call first',
    });
  });

  it('leaves out a malformed or repeated second number and a bad email', async () => {
    for (const extra of [
      { altPhone: '12345', email: 'not-an-email' },
      { altPhone: '01711111111', email: null },
    ]) {
      const body = await sent(extra);
      expect(body).not.toHaveProperty('alternative_phone');
      expect(body).not.toHaveProperty('recipient_email');
    }
  });
});
