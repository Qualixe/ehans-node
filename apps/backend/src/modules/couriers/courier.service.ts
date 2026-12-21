import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  Injectable,
  Logger,
  type OnModuleInit,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AdminUser,
  type CarrybeeSettingsInput,
  COURIER_IDS,
  type CourierChoice,
  type CourierDefaults,
  type CourierName,
  type CourierSettingsView,
  DEFAULT_COURIER_DEFAULTS,
  type PathaoSettingsInput,
  type SteadfastSettingsInput,
} from '@ehans/shared';
import type { Env } from '../../config/env.schema.js';
import { SettingsService } from '../settings/settings.service.js';

/** Settings → Couriers, app_settings key `couriers` (secrets never sent back). */
interface StoredCouriers {
  steadfast: { apiKey: string | null; secretKey: string | null };
  pathao: {
    clientId: string | null;
    clientSecret: string | null;
    username: string | null;
    password: string | null;
    storeId: string | null;
    sandbox: boolean | null;
  };
  carrybee: {
    clientId: string | null;
    clientSecret: string | null;
    clientContext: string | null;
    storeId: string | null;
    sandbox: boolean | null;
  };
  prefs?: { defaultCourier: CourierName | null; autoSend: boolean };
  /** booking defaults per courier (weight, rider note) */
  defaults?: Partial<Record<CourierName, CourierDefaults>>;
  /** webhook secret per courier and when it was last used */
  webhooks?: Partial<Record<CourierName, { secret: string | null; lastAt: string | null }>>;
}

const EMPTY: StoredCouriers = {
  steadfast: { apiKey: null, secretKey: null },
  pathao: {
    clientId: null,
    clientSecret: null,
    username: null,
    password: null,
    storeId: null,
    sandbox: null,
  },
  carrybee: {
    clientId: null,
    clientSecret: null,
    clientContext: null,
    storeId: null,
    sandbox: null,
  },
};

const COURIER_LABEL: Record<CourierName, string> = {
  steadfast: 'Steadfast',
  pathao: 'Pathao',
  carrybee: 'CarryBee',
};

/** The key names the couriers use, and the environment variable each falls back to. */
const ENV_FALLBACK = {
  STEADFAST_API_KEY: ['steadfast', 'apiKey'],
  STEADFAST_SECRET_KEY: ['steadfast', 'secretKey'],
  PATHAO_CLIENT_ID: ['pathao', 'clientId'],
  PATHAO_CLIENT_SECRET: ['pathao', 'clientSecret'],
  PATHAO_USERNAME: ['pathao', 'username'],
  PATHAO_PASSWORD: ['pathao', 'password'],
  PATHAO_STORE_ID: ['pathao', 'storeId'],
} as const;
type KeyName = keyof typeof ENV_FALLBACK;

const hint = (v: string | null | undefined) => (v ? `••••${v.slice(-4)}` : null);
const keep = (v: string | null | undefined, old: string | null) => v?.trim() || old;

/** Status saved when the courier no longer has the parcel (e.g. deleted in its panel). */
export const COURIER_NOT_FOUND = 'not_found';

export interface ParcelRequest {
  /** Our order number (merchant invoice) */
  invoice: string;
  name: string;
  phone: string;
  /** Second number to call (Steadfast `alternative_phone`) */
  altPhone?: string | null;
  /** Steadfast `recipient_email` */
  email?: string | null;
  address: string;
  /** Cash the courier collects */
  cod: number;
  itemDescription: string;
  quantity: number;
  note?: string | null;
  /** Pathao only */
  pathao?: { cityId: number; zoneId: number; areaId?: number | null; weightKg?: number };
  /** Pathao and CarryBee: parcel weight in kg */
  weightKg?: number;
}

export interface ParcelBooking {
  consignmentId: string;
  trackingCode: string | null;
  status: string;
  fee: number | null;
}

export interface CourierOption {
  id: string;
  name: string;
  ready: boolean;
}

const TIMEOUT_MS = 12_000;
const PATHAO_LIVE = 'https://api-hermes.pathao.com';
const PATHAO_SANDBOX = 'https://courier-api-sandbox.pathao.com';
const STEADFAST = 'https://portal.packzy.com/api/v1';
// CarryBee merchant API (Client-ID / Client-Secret / Client-Context headers)
const CARRYBEE_LIVE = 'https://developers.carrybee.com';
const CARRYBEE_SANDBOX = 'https://stage-sandbox.carrybee.com';
/** a webhook's "last used" time is saved at most this often */
const WEBHOOK_TOUCH_MS = 60_000;

/**
 * Courier merchant APIs (glowy App\Support\Couriers): Steadfast (Packzy) and Pathao (Aladdin).
 * Keys come from Settings → Couriers (loaded at start and after every save), else from the
 * server environment; a courier without keys shows as "not set up".
 * This module only talks to the couriers; the orders module stores the consignment.
 */
@Injectable()
export class CourierService implements OnModuleInit {
  private readonly logger = new Logger(CourierService.name);
  /** what Settings → Couriers saved (re-read after each save) */
  private saved: StoredCouriers = EMPTY;
  private pathaoToken: { value: string; expiresAt: number } | null = null;
  private readonly cache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly settings: SettingsService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.reload().catch(() => this.logger.warn('courier settings could not be read'));
  }

  private async reload(): Promise<void> {
    const s = await this.settings.get<StoredCouriers>('couriers', EMPTY);
    this.saved = {
      steadfast: { ...EMPTY.steadfast, ...s.steadfast },
      pathao: { ...EMPTY.pathao, ...s.pathao },
      carrybee: { ...EMPTY.carrybee, ...s.carrybee },
      prefs: s.prefs,
      defaults: s.defaults,
      webhooks: s.webhooks,
    };
    // new keys: sign in to Pathao again, forget its address lists
    this.pathaoToken = null;
    this.cache.clear();
  }

  /** A key from Settings → Couriers, else the server environment. */
  private key(name: KeyName): string | undefined {
    const [courier, field] = ENV_FALLBACK[name];
    const saved = (this.saved[courier] as Record<string, unknown>)[field];
    if (typeof saved === 'string' && saved) return saved;
    const env = this.config.get(name, { infer: true }) as unknown;
    return typeof env === 'string' && env ? env : undefined;
  }

  private fromEnv(names: KeyName[]): boolean {
    return names.some((n) => {
      const [courier, field] = ENV_FALLBACK[n];
      return !(this.saved[courier] as Record<string, unknown>)[field] && Boolean(this.key(n));
    });
  }

  // ---------------------------------------------------------------- Settings → Couriers

  async view(): Promise<CourierSettingsView> {
    await this.reload();
    const sf = this.saved.steadfast;
    const pa = this.saved.pathao;
    return {
      steadfast: {
        apiKeyHint: hint(this.key('STEADFAST_API_KEY')),
        secretKeyHint: hint(this.key('STEADFAST_SECRET_KEY')),
        complete: this.steadfastReady(),
        fromEnv: this.fromEnv(['STEADFAST_API_KEY', 'STEADFAST_SECRET_KEY']) && !sf.apiKey,
      },
      pathao: {
        clientId: this.key('PATHAO_CLIENT_ID') ?? '',
        clientSecretHint: hint(this.key('PATHAO_CLIENT_SECRET')),
        username: this.key('PATHAO_USERNAME') ?? '',
        passwordHint: hint(this.key('PATHAO_PASSWORD')),
        storeId: this.key('PATHAO_STORE_ID') ?? '',
        sandbox: this.pathaoSandbox(),
        complete: this.pathaoReady(),
        fromEnv:
          this.fromEnv([
            'PATHAO_CLIENT_ID',
            'PATHAO_CLIENT_SECRET',
            'PATHAO_USERNAME',
            'PATHAO_PASSWORD',
            'PATHAO_STORE_ID',
          ]) && !pa.clientId,
      },
      carrybee: {
        clientId: this.saved.carrybee.clientId ?? '',
        clientSecretHint: hint(this.saved.carrybee.clientSecret),
        clientContext: this.saved.carrybee.clientContext ?? '',
        storeId: this.saved.carrybee.storeId ?? '',
        sandbox: this.saved.carrybee.sandbox ?? false,
        complete: this.carrybeeReady(),
      },
      defaults: Object.fromEntries(COURIER_IDS.map((c) => [c, this.defaultsFor(c)])) as Record<
        CourierName,
        CourierDefaults
      >,
      webhooks: Object.fromEntries(
        COURIER_IDS.map((c) => [
          c,
          {
            secret: this.saved.webhooks?.[c]?.secret ?? null,
            lastAt: this.saved.webhooks?.[c]?.lastAt ?? null,
          },
        ]),
      ) as CourierSettingsView['webhooks'],
      ...this.preferences(),
    };
  }

  /** What a new booking with this courier starts with. */
  defaultsFor(courier: CourierName): CourierDefaults {
    return { ...DEFAULT_COURIER_DEFAULTS, ...this.saved.defaults?.[courier] };
  }

  async saveDefaults(
    courier: CourierName,
    input: CourierDefaults,
    actor: AdminUser,
  ): Promise<CourierSettingsView> {
    await this.reload();
    await this.settings.set<StoredCouriers>('couriers', {
      ...this.saved,
      defaults: {
        ...this.saved.defaults,
        [courier]: { weightKg: input.weightKg, note: input.note.trim() },
      },
    });
    this.logger.log('courier defaults saved', { staffId: actor.id, courier });
    return this.view();
  }

  // ---------------------------------------------------------------- webhooks

  /** A new webhook secret (the old one stops working at once); null turns the webhook off. */
  async setWebhook(
    courier: CourierName,
    on: boolean,
    actor: AdminUser,
  ): Promise<CourierSettingsView> {
    await this.reload();
    await this.settings.set<StoredCouriers>('couriers', {
      ...this.saved,
      webhooks: {
        ...this.saved.webhooks,
        [courier]: { secret: on ? randomBytes(24).toString('base64url') : null, lastAt: null },
      },
    });
    this.logger.log('courier webhook changed', { staffId: actor.id, courier, on });
    return this.view();
  }

  /** Whether `given` is this courier's webhook secret (constant time; off = never). */
  webhookAccepts(courier: CourierName, given: string | null | undefined): boolean {
    const secret = this.saved.webhooks?.[courier]?.secret;
    if (!secret || !given) return false;
    const a = Buffer.from(given);
    const b = Buffer.from(secret);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Remembers that the courier reached us (shown on the setup card). */
  async webhookUsed(courier: CourierName): Promise<void> {
    const last = this.saved.webhooks?.[courier]?.lastAt;
    if (last && Date.now() - new Date(last).getTime() < WEBHOOK_TOUCH_MS) return;
    const current = this.saved.webhooks?.[courier];
    if (!current?.secret) return;
    this.saved = {
      ...this.saved,
      webhooks: {
        ...this.saved.webhooks,
        [courier]: { ...current, lastAt: new Date().toISOString() },
      },
    };
    await this.settings.set<StoredCouriers>('couriers', this.saved).catch(() => undefined);
  }

  /** Default courier and auto-send (Couriers page). */
  preferences(): { defaultCourier: CourierName | null; autoSend: boolean } {
    return {
      defaultCourier: this.saved.prefs?.defaultCourier ?? null,
      autoSend: this.saved.prefs?.autoSend ?? false,
    };
  }

  async savePreferences(
    input: { defaultCourier: CourierName | null; autoSend: boolean },
    actor: AdminUser,
  ): Promise<CourierSettingsView> {
    await this.reload();
    await this.settings.set<StoredCouriers>('couriers', { ...this.saved, prefs: input });
    await this.reload();
    this.logger.log('courier preferences saved', { staffId: actor.id, autoSend: input.autoSend });
    return this.view();
  }

  async saveCarrybee(input: CarrybeeSettingsInput, actor: AdminUser): Promise<CourierSettingsView> {
    await this.reload();
    const current = this.saved.carrybee;
    if (input.storeId.trim() && !/^\d+$/.test(input.storeId.trim())) {
      throw new UnprocessableEntityException(['The CarryBee store ID is a number.']);
    }
    await this.settings.set<StoredCouriers>('couriers', {
      ...this.saved,
      carrybee: {
        clientId: input.clientId.trim() || null,
        clientContext: input.clientContext.trim() || null,
        storeId: input.storeId.trim() || null,
        sandbox: input.sandbox,
        clientSecret: keep(input.clientSecret, current.clientSecret),
      },
    });
    this.logger.log('carrybee keys saved', { staffId: actor.id, sandbox: input.sandbox });
    return this.view();
  }

  /**
   * Auto-send is on and possible: the default courier books without picking an area by hand
   * (Steadfast; CarryBee finds the area from the address) and has its keys.
   */
  autoSendCourier(): CourierName | null {
    const p = this.preferences();
    if (!p.autoSend) return null;
    if (p.defaultCourier === 'steadfast' && this.steadfastReady()) return 'steadfast';
    if (p.defaultCourier === 'carrybee' && this.carrybeeReady()) return 'carrybee';
    return null;
  }

  async saveSteadfast(
    input: SteadfastSettingsInput,
    actor: AdminUser,
  ): Promise<CourierSettingsView> {
    await this.reload();
    const current = this.saved.steadfast;
    await this.settings.set<StoredCouriers>('couriers', {
      ...this.saved,
      steadfast: {
        apiKey: keep(input.apiKey, current.apiKey),
        secretKey: keep(input.secretKey, current.secretKey),
      },
    });
    this.logger.log('steadfast keys saved', { staffId: actor.id });
    return this.view();
  }

  async savePathao(input: PathaoSettingsInput, actor: AdminUser): Promise<CourierSettingsView> {
    await this.reload();
    const current = this.saved.pathao;
    if (input.storeId.trim() && !/^\d+$/.test(input.storeId.trim())) {
      throw new UnprocessableEntityException(['The Pathao store ID is a number.']);
    }
    await this.settings.set<StoredCouriers>('couriers', {
      ...this.saved,
      pathao: {
        clientId: input.clientId.trim() || null,
        username: input.username.trim() || null,
        storeId: input.storeId.trim() || null,
        sandbox: input.sandbox,
        clientSecret: keep(input.clientSecret, current.clientSecret),
        password: keep(input.password, current.password),
      },
    });
    this.logger.log('pathao keys saved', { staffId: actor.id, sandbox: input.sandbox });
    return this.view();
  }

  /** Removes what this page saved for a courier (environment keys, if any, still apply). */
  async removeKeys(courier: CourierName, actor: AdminUser): Promise<CourierSettingsView> {
    await this.reload();
    await this.settings.set<StoredCouriers>('couriers', {
      ...this.saved,
      [courier]: EMPTY[courier],
    });
    this.logger.log('courier keys removed', { staffId: actor.id, courier });
    return this.view();
  }

  /** Signs in with the keys in use (Steadfast: balance; Pathao: token). No parcel is booked. */
  async test(courier: CourierName): Promise<string> {
    await this.reload();
    if (courier === 'carrybee') {
      if (!this.carrybeeReady()) {
        throw new UnprocessableEntityException(['Save every CarryBee field first.']);
      }
      await this.carrybee('GET', '/api/v2/cities');
      return `Connected to CarryBee (${this.saved.carrybee.sandbox ? 'sandbox' : 'live'}).`;
    }
    if (courier === 'steadfast') {
      const json = await this.steadfast('GET', '/get_balance');
      const balance = Number(json.current_balance);
      return Number.isFinite(balance)
        ? `Connected to Steadfast. Balance ৳${Math.round(balance).toLocaleString('en-US')}.`
        : 'Connected to Steadfast.';
    }
    if (!this.pathaoReady()) {
      throw new UnprocessableEntityException(['Save every Pathao field first.']);
    }
    this.pathaoToken = null;
    await this.pathaoAccessToken();
    return `Connected to Pathao (${this.pathaoSandbox() ? 'sandbox' : 'live'}).`;
  }

  available(): CourierChoice[] {
    const ready: Record<CourierName, boolean> = {
      steadfast: this.steadfastReady(),
      pathao: this.pathaoReady(),
      carrybee: this.carrybeeReady(),
    };
    return COURIER_IDS.map((id) => ({
      id,
      name: COURIER_LABEL[id],
      ready: ready[id],
      ...this.defaultsFor(id),
    }));
  }

  async book(courier: string, parcel: ParcelRequest): Promise<ParcelBooking> {
    if (courier === 'steadfast') return this.steadfastBook(parcel);
    if (courier === 'pathao') return this.pathaoBook(parcel);
    if (courier === 'carrybee') return this.carrybeeBook(parcel);
    throw new UnprocessableEntityException([`Booking with ${courier} isn't supported.`]);
  }

  /** Live courier status, e.g. "in_review", "delivered", "cancelled". */
  async status(courier: string, consignmentId: string): Promise<string> {
    if (courier === 'steadfast') {
      const json = await this.steadfast(
        'GET',
        `/status_by_cid/${encodeURIComponent(consignmentId)}`,
      );
      // a deleted parcel comes back without any delivery status
      return json.delivery_status ? str(json.delivery_status) : COURIER_NOT_FOUND;
    }
    if (courier === 'pathao') {
      const data = this.data(
        await this.pathao('GET', `/aladdin/api/v1/orders/${encodeURIComponent(consignmentId)}`),
      );
      return slug(str(data.order_status_slug ?? data.order_status ?? 'unknown'));
    }
    if (courier === 'carrybee') {
      const data = this.data(
        await this.carrybee('GET', `/api/v2/orders/${encodeURIComponent(consignmentId)}/details`),
      );
      const order = (typeof data.order === 'object' && data.order ? data.order : data) as Record<
        string,
        unknown
      >;
      return slug(str(order.transfer_status ?? order.status ?? order.order_status ?? 'unknown'));
    }
    throw new UnprocessableEntityException([`Tracking ${courier} isn't supported.`]);
  }

  /** The courier status that should move our order ("delivered" → Delivered). */
  static orderStatusFor(
    courier: string,
    status: string,
  ): 'delivered' | 'partial' | 'returned' | null {
    if (courier === 'steadfast') {
      if (status === 'delivered') return 'delivered';
      if (status === 'partial_delivered') return 'partial';
      if (status === 'cancelled') return 'returned';
      return null;
    }
    // Pathao and CarryBee (status slugs and their webhook events, "order.delivered" → "delivered")
    const s = status.replace(/^order[._]/, '').replace(/-/g, '_');
    if (s === 'delivered') return 'delivered';
    if (['partial_delivery', 'partial_delivered'].includes(s)) return 'partial';
    if (['return', 'returned', 'paid_return', 'returned_to_merchant'].includes(s))
      return 'returned';
    return null;
  }

  static trackingUrl(
    courier: string,
    consignmentId: string | null,
    trackingCode: string | null,
    phone: string,
  ): string | null {
    if (courier === 'steadfast' && trackingCode) {
      return `https://steadfast.com.bd/t/${encodeURIComponent(trackingCode)}`;
    }
    if (courier === 'pathao' && consignmentId) {
      return `https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(consignmentId)}&phone=${encodeURIComponent(phone)}`;
    }
    return null;
  }

  // ---------------------------------------------------------------- customer delivery record

  /** Whether a courier's merchant keys are all there. */
  ready(courier: CourierName): boolean {
    return courier === 'steadfast'
      ? this.steadfastReady()
      : courier === 'pathao'
        ? this.pathaoReady()
        : this.carrybeeReady();
  }

  /** Steadfast's customer delivery record (fraud score) for a phone, as Steadfast sends it. */
  steadfastFraudScore(phone: string): Promise<Record<string, unknown>> {
    return this.steadfast('GET', `/fraud_check/score/${encodeURIComponent(phone)}`);
  }

  /**
   * Pathao's customer success record for a phone. Pathao publishes no documentation for it and
   * has served it on two paths; the second is tried when the first is not there.
   */
  async pathaoCustomerSuccess(phone: string): Promise<Record<string, unknown>> {
    try {
      return await this.pathao('POST', '/aladdin/api/v1/user/success', { phone });
    } catch (error) {
      if (
        !(error instanceof UnprocessableEntityException) ||
        !/404|not found/i.test(String(error.getResponse() && JSON.stringify(error.getResponse())))
      ) {
        throw error;
      }
      return this.pathao('POST', '/aladdin/api/v1/user/success-rate', { phone });
    }
  }

  // ---------------------------------------------------------------- Pathao address lists

  pathaoCities(): Promise<{ id: number; name: string }[]> {
    return this.cached('cities', () =>
      this.pathaoList('/aladdin/api/v1/countries/1/city-list', 'city'),
    );
  }

  pathaoZones(cityId: number): Promise<{ id: number; name: string }[]> {
    return this.cached(`zones.${cityId}`, () =>
      this.pathaoList(`/aladdin/api/v1/cities/${cityId}/zone-list`, 'zone'),
    );
  }

  pathaoAreas(zoneId: number): Promise<{ id: number; name: string }[]> {
    return this.cached(`areas.${zoneId}`, () =>
      this.pathaoList(`/aladdin/api/v1/zones/${zoneId}/area-list`, 'area'),
    );
  }

  /** Pathao city for one of our districts (glowy guessCityId). */
  async pathaoCityFor(district: string): Promise<number | null> {
    const needle = district.trim().toLowerCase();
    if (!needle || !this.pathaoReady()) return null;
    const cities = await this.pathaoCities();
    const hit = cities.find(
      (c) => c.name.toLowerCase() === needle || c.name.toLowerCase().startsWith(needle),
    );
    return hit?.id ?? null;
  }

  // ---------------------------------------------------------------- Steadfast

  private steadfastReady(): boolean {
    return Boolean(this.key('STEADFAST_API_KEY') && this.key('STEADFAST_SECRET_KEY'));
  }

  private async steadfastBook(p: ParcelRequest): Promise<ParcelBooking> {
    const json = await this.steadfast('POST', '/create_order', {
      invoice: p.invoice,
      recipient_name: p.name.slice(0, 97),
      recipient_phone: p.phone,
      // only well-formed values: Steadfast refuses the whole parcel over a bad optional field
      ...(p.altPhone && /^01\d{9}$/.test(p.altPhone) && p.altPhone !== p.phone
        ? { alternative_phone: p.altPhone }
        : {}),
      ...(p.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)
        ? { recipient_email: p.email.slice(0, 254) }
        : {}),
      recipient_address: p.address.slice(0, 247),
      cod_amount: p.cod,
      item_description: p.itemDescription.slice(0, 250),
      // one packet per order: the pieces are in item_description ("Belt x2"), not separate lots
      total_lot: 1,
      delivery_type: 0,
      ...(p.note ? { note: p.note.slice(0, 250) } : {}),
    });
    const c = (json.consignment ?? {}) as Record<string, unknown>;
    if (!c.consignment_id) {
      throw new UnprocessableEntityException([
        `Steadfast: ${str(json.message ?? 'the parcel was not created.')}`,
      ]);
    }
    return {
      consignmentId: str(c.consignment_id),
      trackingCode: c.tracking_code ? str(c.tracking_code) : null,
      status: str(c.status ?? 'in_review'),
      fee: null,
    };
  }

  private async steadfast(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
  ): Promise<Record<string, unknown>> {
    if (!this.steadfastReady()) {
      throw new UnprocessableEntityException([
        'Steadfast is not set up (add its keys in Settings → Couriers).',
      ]);
    }
    const res = await this.http('Steadfast', STEADFAST + path, {
      method,
      headers: {
        'Api-Key': this.key('STEADFAST_API_KEY')!,
        'Secret-Key': this.key('STEADFAST_SECRET_KEY')!,
      },
      body,
    });
    // Steadfast also reports failures in the body ("status": 400)
    if (!res.ok || (res.json.status !== undefined && Number(res.json.status) !== 200)) {
      throw this.failure('Steadfast', res);
    }
    return res.json;
  }

  // ---------------------------------------------------------------- Pathao

  private pathaoReady(): boolean {
    return [
      'PATHAO_CLIENT_ID',
      'PATHAO_CLIENT_SECRET',
      'PATHAO_USERNAME',
      'PATHAO_PASSWORD',
      'PATHAO_STORE_ID',
    ].every((k) => Boolean(this.key(k as KeyName)));
  }

  private pathaoSandbox(): boolean {
    const saved = this.saved.pathao.sandbox;
    return saved ?? Boolean(this.config.get('PATHAO_SANDBOX', { infer: true }));
  }

  private pathaoBase(): string {
    return this.pathaoSandbox() ? PATHAO_SANDBOX : PATHAO_LIVE;
  }

  private async pathaoBook(p: ParcelRequest): Promise<ParcelBooking> {
    if (!p.pathao) throw new UnprocessableEntityException(['Choose the Pathao city and zone.']);
    const data = this.data(
      await this.pathao('POST', '/aladdin/api/v1/orders', {
        store_id: Number(this.key('PATHAO_STORE_ID')),
        merchant_order_id: p.invoice,
        recipient_name: p.name.slice(0, 97),
        recipient_phone: p.phone,
        recipient_address: p.address.slice(0, 217),
        recipient_city: p.pathao.cityId,
        recipient_zone: p.pathao.zoneId,
        ...(p.pathao.areaId ? { recipient_area: p.pathao.areaId } : {}),
        delivery_type: 48,
        item_type: 2,
        item_quantity: Math.max(1, p.quantity),
        item_weight: p.weightKg ?? p.pathao.weightKg ?? this.defaultsFor('pathao').weightKg,
        item_description: p.itemDescription.slice(0, 250),
        amount_to_collect: p.cod,
        ...(p.note ? { special_instruction: p.note.slice(0, 250) } : {}),
      }),
    );
    if (!data.consignment_id)
      throw new UnprocessableEntityException(['Pathao: the parcel was not created.']);
    return {
      consignmentId: str(data.consignment_id),
      trackingCode: str(data.consignment_id),
      status: slug(str(data.order_status ?? 'Pending')),
      fee: data.delivery_fee !== undefined ? Math.round(Number(data.delivery_fee)) : null,
    };
  }

  private async pathaoAccessToken(): Promise<string> {
    if (this.pathaoToken && this.pathaoToken.expiresAt > Date.now()) return this.pathaoToken.value;
    const res = await this.http('Pathao', `${this.pathaoBase()}/aladdin/api/v1/issue-token`, {
      method: 'POST',
      body: {
        client_id: this.key('PATHAO_CLIENT_ID'),
        client_secret: this.key('PATHAO_CLIENT_SECRET'),
        username: this.key('PATHAO_USERNAME'),
        password: this.key('PATHAO_PASSWORD'),
        grant_type: 'password',
      },
    });
    const token = str(res.json.access_token ?? '');
    if (!res.ok || !token) throw this.failure('Pathao', res);
    const lifetime = Math.max(60, Number(res.json.expires_in ?? 3600) - 300);
    this.pathaoToken = { value: token, expiresAt: Date.now() + lifetime * 1000 };
    return token;
  }

  private async pathao(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
    retried = false,
  ): Promise<Record<string, unknown>> {
    if (!this.pathaoReady()) {
      throw new UnprocessableEntityException([
        'Pathao is not set up (add its keys in Settings → Couriers).',
      ]);
    }
    const res = await this.http('Pathao', this.pathaoBase() + path, {
      method,
      headers: { Authorization: `Bearer ${await this.pathaoAccessToken()}` },
      body,
    });
    // a revoked token: get a fresh one once
    if (res.status === 401 && !retried) {
      this.pathaoToken = null;
      return this.pathao(method, path, body, true);
    }
    if (!res.ok) throw this.failure('Pathao', res);
    return res.json;
  }

  private async pathaoList(path: string, kind: string): Promise<{ id: number; name: string }[]> {
    const data = this.data(await this.pathao('GET', path));
    const list = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : [];
    return (list as Record<string, unknown>[]).map((row) => ({
      id: Number(row[`${kind}_id`] ?? row.id),
      name: str(row[`${kind}_name`] ?? row.name ?? ''),
    }));
  }

  private data(json: Record<string, unknown>): Record<string, unknown> {
    return (typeof json.data === 'object' && json.data !== null ? json.data : json) as Record<
      string,
      unknown
    >;
  }

  // ---------------------------------------------------------------- CarryBee

  private carrybeeReady(): boolean {
    const c = this.saved.carrybee;
    return Boolean(c.clientId && c.clientSecret && c.clientContext && c.storeId);
  }

  /**
   * CarryBee needs its own city and zone ids: it finds them from the address text
   * (address-details), so staff don't pick from lists like Pathao.
   */
  private async carrybeeBook(p: ParcelRequest): Promise<ParcelBooking> {
    const place = this.data(
      await this.carrybee('POST', '/api/v2/address-details', { query: p.address }),
    );
    const cityId = Number(place.city_id);
    const zoneId = Number(place.zone_id);
    if (!cityId || !zoneId) {
      throw new UnprocessableEntityException([
        'CarryBee could not find the area for this address. Add the area and district to the address and try again.',
      ]);
    }
    const grams = Math.min(
      25_000,
      Math.max(100, Math.round((p.weightKg ?? this.defaultsFor('carrybee').weightKg) * 1000)),
    );
    const data = this.data(
      await this.carrybee('POST', '/api/v2/orders', {
        store_id: this.saved.carrybee.storeId,
        merchant_order_id: p.invoice,
        delivery_type: 1,
        product_type: 1,
        recipient_phone: p.phone,
        recipient_name: p.name.slice(0, 97),
        recipient_address: p.address.slice(0, 247),
        city_id: cityId,
        zone_id: zoneId,
        ...(Number(place.area_id) ? { area_id: Number(place.area_id) } : {}),
        item_weight: grams,
        item_quantity: Math.max(1, p.quantity),
        collectable_amount: p.cod,
        product_description: p.itemDescription.slice(0, 250),
      }),
    );
    const order = (typeof data.order === 'object' && data.order ? data.order : data) as Record<
      string,
      unknown
    >;
    if (!order.consignment_id) {
      throw new UnprocessableEntityException(['CarryBee: the parcel was not created.']);
    }
    return {
      consignmentId: str(order.consignment_id),
      trackingCode: str(order.consignment_id),
      status: 'pending',
      fee: order.delivery_fee !== undefined ? Math.round(Number(order.delivery_fee)) : null,
    };
  }

  private async carrybee(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
  ): Promise<Record<string, unknown>> {
    if (!this.carrybeeReady()) {
      throw new UnprocessableEntityException([
        'CarryBee is not set up (add its keys on the Couriers page).',
      ]);
    }
    const c = this.saved.carrybee;
    const res = await this.http('CarryBee', (c.sandbox ? CARRYBEE_SANDBOX : CARRYBEE_LIVE) + path, {
      method,
      headers: {
        'Client-ID': c.clientId!,
        'Client-Secret': c.clientSecret!,
        'Client-Context': c.clientContext!,
      },
      body,
    });
    // CarryBee also reports failures in the body ("error": true / "errors": {...})
    if (!res.ok || res.json.error === true || res.json.status === false || res.json.errors) {
      throw this.failure('CarryBee', res);
    }
    return res.json;
  }

  // ---------------------------------------------------------------- shared

  private async http(
    courier: string,
    url: string,
    init: { method: 'GET' | 'POST'; headers?: Record<string, string>; body?: object },
  ): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
    let res: Response;
    try {
      res = await fetch(url, {
        method: init.method,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...init.headers,
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      this.logger.warn('courier unreachable', { courier });
      throw new UnprocessableEntityException([
        `${courier}: could not reach the server. Please try again.`,
      ]);
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, json: typeof json === 'object' && json ? json : {} };
  }

  private failure(courier: string, res: { status: number; json: Record<string, unknown> }) {
    this.logger.warn('courier rejected the request', { courier, status: res.status });
    const errors = res.json.errors;
    const first =
      errors && typeof errors === 'object'
        ? Object.values(errors as Record<string, unknown>)
            .flat()
            .find((v) => typeof v === 'string')
        : undefined;
    const message =
      first ??
      res.json.message ??
      res.json.error ??
      `the request was rejected (HTTP ${res.status})`;
    return new UnprocessableEntityException([`${courier}: ${str(message)}`]);
  }

  private async cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.value as T;
    const value = await load();
    this.cache.set(key, { value, expiresAt: Date.now() + 24 * 3600_000 });
    return value;
  }
}

/** Text from an untyped JSON field (numbers too); anything else becomes the fallback. */
const str = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? `${v}` : fallback;

const slug = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
