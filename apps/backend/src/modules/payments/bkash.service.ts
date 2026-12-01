import {
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AdminUser,
  BkashMode,
  BkashSettingsInput,
  BkashSettingsView,
  PublicPaymentOptions,
} from '@ehans/shared';
import { SettingsService } from '../settings/settings.service.js';
import { BkashClient, type BkashCredentials, BkashError } from './bkash-client.js';

/** Saved in app_settings key `payments`; secrets never leave the server (like Settings → SMS). */
interface StoredPayments {
  bkash: {
    enabled: boolean;
    mode: BkashMode;
    username: string;
    password: string | null;
    appKey: string | null;
    appSecret: string | null;
  };
}

const DEFAULTS: StoredPayments = {
  bkash: {
    enabled: false,
    mode: 'sandbox',
    username: '',
    password: null,
    appKey: null,
    appSecret: null,
  },
};

const hint = (v: string | null) => (v ? `••••${v.slice(-4)}` : null);

/**
 * Settings → Payments: the bKash merchant credentials, and a ready client for the orders
 * module (which owns the orders and their payment state).
 */
@Injectable()
export class BkashService {
  private readonly logger = new Logger(BkashService.name);
  private client: { key: string; value: BkashClient } | null = null;

  constructor(private readonly settings: SettingsService) {}

  private async stored(): Promise<StoredPayments['bkash']> {
    const s = await this.settings.get<StoredPayments>('payments', DEFAULTS);
    return { ...DEFAULTS.bkash, ...s.bkash };
  }

  private static complete(b: StoredPayments['bkash']): boolean {
    return Boolean(b.username && b.password && b.appKey && b.appSecret);
  }

  async view(): Promise<BkashSettingsView> {
    const b = await this.stored();
    return {
      enabled: b.enabled,
      mode: b.mode,
      username: b.username,
      passwordHint: hint(b.password),
      appKeyHint: hint(b.appKey),
      appSecretHint: hint(b.appSecret),
      complete: BkashService.complete(b),
    };
  }

  async save(input: BkashSettingsInput, actor: AdminUser): Promise<BkashSettingsView> {
    const current = await this.stored();
    const keep = (v: string | null | undefined, old: string | null) => v?.trim() || old;
    const next: StoredPayments['bkash'] = {
      enabled: input.enabled,
      mode: input.mode,
      username: input.username.trim(),
      password: keep(input.password, current.password),
      appKey: keep(input.appKey, current.appKey),
      appSecret: keep(input.appSecret, current.appSecret),
    };
    if (next.enabled && !BkashService.complete(next)) {
      throw new BadRequestException([
        'Fill in the bKash username, password, app key and app secret before switching it on.',
      ]);
    }
    await this.settings.set<StoredPayments>('payments', { bkash: next });
    this.client = null;
    this.logger.log('bkash settings saved', {
      staffId: actor.id,
      enabled: next.enabled,
      mode: next.mode,
      keysChanged: next.appKey !== current.appKey || next.appSecret !== current.appSecret,
    });
    return this.view();
  }

  /** Removes the saved credentials and switches bKash off. */
  async removeKeys(actor: AdminUser): Promise<BkashSettingsView> {
    const current = await this.stored();
    await this.settings.set<StoredPayments>('payments', {
      bkash: { ...current, enabled: false, password: null, appKey: null, appSecret: null },
    });
    this.client = null;
    this.logger.log('bkash credentials removed', { staffId: actor.id });
    return this.view();
  }

  /** Signs in to bKash with the saved credentials (no payment is made). */
  async test(): Promise<string> {
    const b = await this.stored();
    if (!BkashService.complete(b)) {
      throw new BadRequestException([
        'Save the bKash username, password, app key and app secret first.',
      ]);
    }
    try {
      await this.freshClient(b).grantToken();
    } catch (e) {
      if (e instanceof BkashError) throw new UnprocessableEntityException([`bKash: ${e.message}`]);
      throw e;
    }
    return `Connected to bKash (${b.mode === 'live' ? 'live' : 'sandbox'}).`;
  }

  private freshClient(b: StoredPayments['bkash']): BkashClient {
    return new BkashClient({
      mode: b.mode,
      username: b.username,
      password: b.password!,
      appKey: b.appKey!,
      appSecret: b.appSecret!,
    } satisfies BkashCredentials);
  }

  /** Checkout may offer bKash: switched on and every credential filled in. */
  async enabled(): Promise<boolean> {
    const b = await this.stored();
    return b.enabled && BkashService.complete(b);
  }

  async publicOptions(): Promise<PublicPaymentOptions> {
    return { bkash: await this.enabled() };
  }

  /**
   * The API client for the saved credentials (kept while they don't change, so its token is
   * reused). `requireEnabled` = false still works for orders already paid when bKash is off later
   * (checking or refunding them).
   */
  async api({ requireEnabled = true }: { requireEnabled?: boolean } = {}): Promise<BkashClient> {
    const b = await this.stored();
    if ((requireEnabled && !b.enabled) || !BkashService.complete(b)) {
      throw new BadRequestException([
        'bKash payment is unavailable right now. Please choose cash on delivery.',
      ]);
    }
    const key = [b.mode, b.username, b.password, b.appKey, b.appSecret].join('|');
    if (this.client?.key !== key) this.client = { key, value: this.freshClient(b) };
    return this.client.value;
  }
}
