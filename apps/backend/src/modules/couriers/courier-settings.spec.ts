import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../../config/env.schema.js';
import type { SettingsService } from '../settings/settings.service.js';
import { CourierService } from './courier.service.js';

function setup(saved: object, env: Partial<Record<keyof Env, unknown>>) {
  let stored: object = saved;
  const settings = {
    get: vi.fn(async (_key: string, defaults: object) => ({ ...defaults, ...stored })),
    set: vi.fn(async (_key: string, value: object) => {
      stored = value;
      return value;
    }),
  };
  const config = { get: vi.fn((k: keyof Env) => env[k]) };
  const service = new CourierService(
    config as unknown as ConfigService<Env, true>,
    settings as unknown as SettingsService,
  );
  return { service, settings, stored: () => stored };
}
const admin = { id: 'a1', name: 'Owner' } as never;

describe('Settings → Couriers', () => {
  it('uses keys saved in Settings before the environment', async () => {
    const t = setup(
      { steadfast: { apiKey: 'SAVED-API-1234', secretKey: 'SAVED-SECRET-9999' } },
      { STEADFAST_API_KEY: 'ENV-API-0000', STEADFAST_SECRET_KEY: 'ENV-SECRET-0000' },
    );
    const v = await t.service.view();
    expect(v.steadfast).toMatchObject({ apiKeyHint: '••••1234', complete: true, fromEnv: false });
    expect(t.service.available().find((c) => c.id === 'steadfast')?.ready).toBe(true);
  });

  it('falls back to the environment, and says so', async () => {
    const t = setup(
      {},
      { STEADFAST_API_KEY: 'ENV-API-0000', STEADFAST_SECRET_KEY: 'ENV-SECRET-1111' },
    );
    const v = await t.service.view();
    expect(v.steadfast).toMatchObject({ secretKeyHint: '••••1111', complete: true, fromEnv: true });
    expect(v.pathao.complete).toBe(false);
  });

  it('keeps a saved secret when the field is left empty, and never returns it', async () => {
    const t = setup({}, {});
    await t.service.saveSteadfast({ apiKey: 'A-1234', secretKey: 'S-5678' }, admin);
    const v = await t.service.saveSteadfast({ apiKey: '', secretKey: null }, admin);
    expect(v.steadfast).toMatchObject({ apiKeyHint: '••••1234', secretKeyHint: '••••5678' });
    expect(JSON.stringify(v)).not.toContain('S-5678');
  });

  it('refuses a store ID that is not a number', async () => {
    const t = setup({}, {});
    await expect(
      t.service.savePathao(
        { clientId: 'c', username: 'u@example.com', storeId: 'abc', sandbox: true },
        admin,
      ),
    ).rejects.toThrow();
  });
});
