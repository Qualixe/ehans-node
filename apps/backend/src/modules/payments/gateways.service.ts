import {
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AdminUser,
  BkashMode,
  ManualMethod,
  ManualPaymentSettings,
  ManualWallet,
  NagadSettingsInput,
  NagadSettingsView,
  SslcommerzSettingsInput,
  SslcommerzSettingsView,
} from '@ehans/shared';
import { SettingsService } from '../settings/settings.service.js';
import { createPrivateKey, createPublicKey, publicEncrypt, sign } from 'node:crypto';
import { NagadClient, NagadError, pem } from './nagad-client.js';
import { SslcommerzClient, SslcommerzError } from './sslcommerz-client.js';

const hint = (v: string | null) => (v ? `••••${v.trim().slice(-4)}` : null);
const keep = (v: string | null | undefined, old: string | null) => v?.trim() || old;

interface StoredNagad {
  enabled: boolean;
  mode: BkashMode;
  merchantId: string;
  merchantNumber: string;
  privateKey: string | null;
  publicKey: string | null;
}

interface StoredSsl {
  enabled: boolean;
  mode: BkashMode;
  storeId: string;
  storePassword: string | null;
}

const NAGAD_DEFAULTS: StoredNagad = {
  enabled: false,
  mode: 'sandbox',
  merchantId: '',
  merchantNumber: '',
  privateKey: null,
  publicKey: null,
};
const SSL_DEFAULTS: StoredSsl = {
  enabled: false,
  mode: 'sandbox',
  storeId: '',
  storePassword: null,
};

const MANUAL_DEFAULTS: ManualPaymentSettings = {
  bkash: { enabled: false, number: '', kind: 'personal' },
  nagad: { enabled: false, number: '', kind: 'personal' },
};

const nagadComplete = (n: StoredNagad) =>
  Boolean(n.merchantId && n.merchantNumber && n.privateKey && n.publicKey);
const sslComplete = (s: StoredSsl) => Boolean(s.storeId && s.storePassword);

/**
 * Settings → Payments for Nagad and SSLCommerz (app_settings keys `payments_nagad` and
 * `payments_sslcommerz`; secrets never sent back, like bKash), and ready API clients for the
 * orders module.
 */
@Injectable()
export class GatewaysService {
  private readonly logger = new Logger(GatewaysService.name);

  constructor(private readonly settings: SettingsService) {}

  // ---------------------------------------------------------------- Nagad

  private async nagad(): Promise<StoredNagad> {
    return { ...NAGAD_DEFAULTS, ...(await this.settings.get('payments_nagad', NAGAD_DEFAULTS)) };
  }

  async nagadView(): Promise<NagadSettingsView> {
    const n = await this.nagad();
    return {
      enabled: n.enabled,
      mode: n.mode,
      merchantId: n.merchantId,
      merchantNumber: n.merchantNumber,
      privateKeyHint: hint(n.privateKey),
      publicKeyHint: hint(n.publicKey),
      complete: nagadComplete(n),
    };
  }

  async saveNagad(input: NagadSettingsInput, actor: AdminUser): Promise<NagadSettingsView> {
    const current = await this.nagad();
    const next: StoredNagad = {
      enabled: input.enabled,
      mode: input.mode,
      merchantId: input.merchantId.trim(),
      merchantNumber: input.merchantNumber.trim(),
      privateKey: keep(input.privateKey, current.privateKey),
      publicKey: keep(input.publicKey, current.publicKey),
    };
    if (next.enabled && !nagadComplete(next)) {
      throw new BadRequestException([
        'Fill in the Nagad merchant ID, merchant number and both keys before switching it on.',
      ]);
    }
    await this.settings.set('payments_nagad', next);
    this.logger.log('nagad settings saved', {
      staffId: actor.id,
      enabled: next.enabled,
      mode: next.mode,
    });
    return this.nagadView();
  }

  async removeNagadKeys(actor: AdminUser): Promise<NagadSettingsView> {
    const current = await this.nagad();
    await this.settings.set('payments_nagad', {
      ...current,
      enabled: false,
      privateKey: null,
      publicKey: null,
    });
    this.logger.log('nagad keys removed', { staffId: actor.id });
    return this.nagadView();
  }

  /** Checks the keys locally (sign + encrypt); Nagad has no sign-in call to try. */
  async testNagad(): Promise<string> {
    const n = await this.nagad();
    if (!nagadComplete(n))
      throw new BadRequestException(['Save the Nagad merchant details and keys first.']);
    try {
      const priv = createPrivateKey(pem(n.privateKey!, 'PRIVATE'));
      sign('sha256', Buffer.from('test'), priv);
      publicEncrypt(createPublicKey(pem(n.publicKey!, 'PUBLIC')), Buffer.from('test'));
    } catch {
      throw new UnprocessableEntityException([
        'Nagad: a key could not be read. Paste the keys exactly as Nagad sent them.',
      ]);
    }
    return `The Nagad keys are readable (${n.mode === 'live' ? 'live' : 'sandbox'}). Place a small test order to try a payment.`;
  }

  async nagadEnabled(): Promise<boolean> {
    const n = await this.nagad();
    return n.enabled && nagadComplete(n);
  }

  /** `requireEnabled` = false still checks orders already paid when Nagad is off later. */
  async nagadApi({ requireEnabled = true } = {}): Promise<NagadClient> {
    const n = await this.nagad();
    if ((requireEnabled && !n.enabled) || !nagadComplete(n)) {
      throw new BadRequestException([
        'Nagad payment is unavailable right now. Please choose cash on delivery.',
      ]);
    }
    return new NagadClient({
      mode: n.mode,
      merchantId: n.merchantId,
      merchantNumber: n.merchantNumber,
      privateKey: n.privateKey!,
      publicKey: n.publicKey!,
    });
  }

  // ---------------------------------------------------------------- Send Money

  /** Send Money wallets (app_settings `payments_manual`; nothing secret in it). */
  async manual(): Promise<ManualPaymentSettings> {
    const saved = await this.settings.get<Partial<ManualPaymentSettings>>(
      'payments_manual',
      MANUAL_DEFAULTS,
    );
    return {
      bkash: { ...MANUAL_DEFAULTS.bkash, ...saved.bkash },
      nagad: { ...MANUAL_DEFAULTS.nagad, ...saved.nagad },
    };
  }

  async saveManual(input: ManualPaymentSettings, actor: AdminUser): Promise<ManualPaymentSettings> {
    const clean = (w: ManualWallet): ManualWallet => ({
      enabled: w.enabled && Boolean(w.number),
      number: w.number,
      kind: w.kind,
    });
    const next = { bkash: clean(input.bkash), nagad: clean(input.nagad) };
    await this.settings.set('payments_manual', next);
    this.logger.log('send money settings saved', {
      staffId: actor.id,
      bkash: next.bkash.enabled,
      nagad: next.nagad.enabled,
    });
    return next;
  }

  /** The wallet a Send Money order goes to, or null when it is switched off. */
  async manualWallet(method: ManualMethod): Promise<ManualWallet | null> {
    const w = (await this.manual())[method === 'nagad_manual' ? 'nagad' : 'bkash'];
    return w.enabled && w.number ? w : null;
  }

  async manualEnabled(): Promise<boolean> {
    const m = await this.manual();
    return (m.bkash.enabled && !!m.bkash.number) || (m.nagad.enabled && !!m.nagad.number);
  }

  // ---------------------------------------------------------------- SSLCommerz

  private async ssl(): Promise<StoredSsl> {
    return { ...SSL_DEFAULTS, ...(await this.settings.get('payments_sslcommerz', SSL_DEFAULTS)) };
  }

  async sslView(): Promise<SslcommerzSettingsView> {
    const s = await this.ssl();
    return {
      enabled: s.enabled,
      mode: s.mode,
      storeId: s.storeId,
      storePasswordHint: hint(s.storePassword),
      complete: sslComplete(s),
    };
  }

  async saveSsl(input: SslcommerzSettingsInput, actor: AdminUser): Promise<SslcommerzSettingsView> {
    const current = await this.ssl();
    const next: StoredSsl = {
      enabled: input.enabled,
      mode: input.mode,
      storeId: input.storeId.trim(),
      storePassword: keep(input.storePassword, current.storePassword),
    };
    if (next.enabled && !sslComplete(next)) {
      throw new BadRequestException([
        'Fill in the SSLCommerz store ID and store password before switching it on.',
      ]);
    }
    await this.settings.set('payments_sslcommerz', next);
    this.logger.log('sslcommerz settings saved', {
      staffId: actor.id,
      enabled: next.enabled,
      mode: next.mode,
    });
    return this.sslView();
  }

  async removeSslKeys(actor: AdminUser): Promise<SslcommerzSettingsView> {
    const current = await this.ssl();
    await this.settings.set('payments_sslcommerz', {
      ...current,
      enabled: false,
      storePassword: null,
    });
    this.logger.log('sslcommerz password removed', { staffId: actor.id });
    return this.sslView();
  }

  async testSsl(): Promise<string> {
    const s = await this.ssl();
    if (!sslComplete(s))
      throw new BadRequestException(['Save the SSLCommerz store ID and password first.']);
    try {
      await (await this.sslApi({ requireEnabled: false })).test();
    } catch (e) {
      if (e instanceof SslcommerzError) throw new UnprocessableEntityException([e.message]);
      throw e;
    }
    return `Connected to SSLCommerz (${s.mode === 'live' ? 'live' : 'sandbox'}).`;
  }

  async sslEnabled(): Promise<boolean> {
    const s = await this.ssl();
    return s.enabled && sslComplete(s);
  }

  async sslApi({ requireEnabled = true } = {}): Promise<SslcommerzClient> {
    const s = await this.ssl();
    if ((requireEnabled && !s.enabled) || !sslComplete(s)) {
      throw new BadRequestException([
        'Card / mobile banking payment is unavailable right now. Please choose cash on delivery.',
      ]);
    }
    return new SslcommerzClient({
      mode: s.mode,
      storeId: s.storeId,
      storePassword: s.storePassword!,
    });
  }
}

export { NagadError, SslcommerzError };
