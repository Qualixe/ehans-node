import {
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AdminUser,
  BdCourierKeyView,
  FraudCheckDto,
  FraudCourierRow,
  FraudSource,
} from '@ehans/shared';
import type { Env } from '../../config/env.schema.js';
import type { FraudCheck } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { CourierService } from '../couriers/courier.service.js';
import { normalizePhone, type ParsedCheck, parseBdCourier } from './bd-courier.js';
import {
  parsePathaoSuccess,
  parseSteadfastScore,
  UnreadableCheckError,
} from './courier-sources.js';

const SOURCE_NAME: Record<FraudSource, string> = {
  bdcourier: 'BD Courier',
  steadfast: 'Steadfast',
  pathao: 'Pathao',
};

const TIMEOUT_MS = 20_000;

/**
 * Customer delivery history ("fraud check") from BD Courier (glowy App\Support\BdCourier).
 * BD Courier aggregates a phone number's parcels across Pathao, Steadfast, RedX, Paperfly …
 * Results are saved per phone and reused for BDCOURIER_CACHE_HOURS to save API credit.
 * The API key is set in Settings → Couriers (app_settings key `bdcourier`, loaded at start and
 * after each save), else BDCOURIER_API_KEY from the server environment.
 */
@Injectable()
export class FraudService implements OnModuleInit {
  private readonly logger = new Logger(FraudService.name);
  private readonly envKey: string | undefined;
  /** the key saved in Settings → Couriers */
  private savedKey: string | null = null;
  /** Fraud checker → Integrations: the main source */
  private source: FraudSource = 'bdcourier';
  /** Fraud checker on/off (off = no lookups at all; saved results stay) */
  private on = true;
  private readonly endpoint: string;
  private readonly cacheMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
    private readonly settings: SettingsService,
    private readonly couriers: CourierService,
  ) {
    this.envKey = config.get('BDCOURIER_API_KEY', { infer: true });
    this.endpoint = config.get('BDCOURIER_ENDPOINT', { infer: true });
    this.cacheMs = config.get('BDCOURIER_CACHE_HOURS', { infer: true }) * 3600_000;
  }

  async onModuleInit(): Promise<void> {
    await this.reload().catch(() => this.logger.warn('fraud check key could not be read'));
  }

  private async reload(): Promise<void> {
    const s = await this.settings.get<{
      apiKey: string | null;
      source?: FraudSource;
      on?: boolean;
    }>('bdcourier', { apiKey: null });
    this.savedKey = typeof s.apiKey === 'string' && s.apiKey ? s.apiKey : null;
    this.source = s.source && s.source in SOURCE_NAME ? s.source : 'bdcourier';
    this.on = s.on !== false;
  }

  private sourceReady(source: FraudSource): boolean {
    return source === 'bdcourier' ? Boolean(this.apiKey) : this.couriers.ready(source);
  }

  /** Fraud checker → Integrations: which source every check uses. */
  async setSource(source: FraudSource, actor: AdminUser): Promise<BdCourierKeyView> {
    await this.reload();
    if (!this.sourceReady(source)) {
      throw new UnprocessableEntityException(
        source === 'bdcourier'
          ? 'Add the BD Courier API key first.'
          : `Connect ${SOURCE_NAME[source]} on the Couriers page first.`,
      );
    }
    await this.settings.set('bdcourier', { apiKey: this.savedKey, source, on: this.on });
    this.logger.log('fraud source changed', { staffId: actor.id, source });
    return this.keyView();
  }

  /** Settings → Couriers first, else the environment. */
  private get apiKey(): string | undefined {
    return this.savedKey ?? this.envKey ?? undefined;
  }

  /** The on/off switch alone (off = say "switched off", not "not set up"). */
  get switchedOff(): boolean {
    return !this.on;
  }

  /** Switched on and its source connected: lookups can run. */
  get enabled(): boolean {
    return this.on && this.sourceReady(this.source);
  }

  /** The fraud checker's on/off switch (Fraud checker page). */
  async setOn(on: boolean, actor: AdminUser): Promise<BdCourierKeyView> {
    await this.reload();
    await this.settings.set('bdcourier', { apiKey: this.savedKey, source: this.source, on });
    this.logger.log(on ? 'fraud checker switched on' : 'fraud checker switched off', {
      staffId: actor.id,
    });
    return this.keyView();
  }

  // ---------------------------------------------------------------- Settings → Couriers

  async keyView(): Promise<BdCourierKeyView> {
    await this.reload();
    const key = this.apiKey;
    return {
      on: this.on,
      apiKeyHint: key ? `••••${key.slice(-4)}` : null,
      complete: Boolean(key),
      fromEnv: !this.savedKey && Boolean(this.envKey),
      source: this.source,
      sources: (Object.keys(SOURCE_NAME) as FraudSource[]).map((id) => ({
        id,
        name: SOURCE_NAME[id],
        ready: this.sourceReady(id),
      })),
    };
  }

  /** Saves the key (empty keeps the saved one). */
  async saveKey(apiKey: string | null | undefined, actor: AdminUser): Promise<BdCourierKeyView> {
    const next = apiKey?.trim();
    if (next) {
      await this.settings.set('bdcourier', { apiKey: next, source: this.source, on: this.on });
      this.logger.log('bd courier key saved', { staffId: actor.id });
    }
    return this.keyView();
  }

  async removeKey(actor: AdminUser): Promise<BdCourierKeyView> {
    // without a key BD Courier can't be the source any more
    await this.settings.set('bdcourier', {
      apiKey: null,
      source: this.source === 'bdcourier' ? 'bdcourier' : this.source,
      on: this.on,
    });
    this.logger.log('bd courier key removed', { staffId: actor.id });
    return this.keyView();
  }

  /** Saved results for these phones (no API calls), keyed by normalized phone. */
  async saved(phones: string[]): Promise<Record<string, FraudCheckDto>> {
    const rows = await this.prisma.fraudCheck.findMany({
      where: { phone: { in: [...new Set(phones.map(normalizePhone))] } },
    });
    return Object.fromEntries(rows.map((r) => [r.phone, toDto(r)]));
  }

  /** Numbers looked up most recently (Fraud checker "Recent"). */
  async recentPhones(limit = 6): Promise<string[]> {
    const rows = await this.prisma.fraudCheck.findMany({
      orderBy: { checkedAt: 'desc' },
      take: limit,
      select: { phone: true },
    });
    return rows.map((r) => r.phone);
  }

  async savedOne(phone: string): Promise<FraudCheckDto | null> {
    const row = await this.prisma.fraudCheck.findUnique({
      where: { phone: normalizePhone(phone) },
    });
    return row ? toDto(row) : null;
  }

  /** The saved result, refreshed from BD Courier when missing, older than the cache, or `fresh`. */
  async check(rawPhone: string, fresh = false): Promise<FraudCheckDto> {
    if (!this.on) {
      throw new ServiceUnavailableException(
        'The fraud checker is switched off. Turn it on on the Fraud checker page.',
      );
    }
    const phone = normalizePhone(rawPhone);
    const cached = await this.prisma.fraudCheck.findUnique({ where: { phone } });
    if (cached && !fresh && Date.now() - cached.checkedAt.getTime() < this.cacheMs) {
      return toDto(cached);
    }
    const parsed = await this.fetch(phone);
    const data = { ...parsed, couriers: parsed.couriers as object[], checkedAt: new Date() };
    const row = await this.prisma.fraudCheck.upsert({
      where: { phone },
      create: { phone, ...data },
      update: data,
    });
    return toDto(row);
  }

  private async fetch(phone: string): Promise<ParsedCheck> {
    if (this.source !== 'bdcourier') return this.fetchFromCourier(this.source, phone);
    if (!this.apiKey) {
      throw new UnprocessableEntityException(
        'Add your BD Courier API key in Settings → Fraud checker to enable fraud checks.',
      );
    }
    let response: Response;
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      this.logger.warn('bd courier unreachable');
      throw new UnprocessableEntityException('Could not reach BD Courier. Please try again.');
    }
    const json: unknown = await response.json().catch(() => null);
    const body = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
    if (!response.ok || body.status === 'error') {
      this.logger.warn('bd courier rejected the request', { status: response.status });
      const message = [body.message, body.error].find((m) => typeof m === 'string' && m);
      throw new UnprocessableEntityException(
        (message as string | undefined) ??
          `BD Courier rejected the request (HTTP ${response.status}).`,
      );
    }
    return parseBdCourier(json);
  }

  /** A courier's own record (Steadfast fraud score, Pathao customer success). */
  private async fetchFromCourier(
    source: 'steadfast' | 'pathao',
    phone: string,
  ): Promise<ParsedCheck> {
    const json =
      source === 'steadfast'
        ? await this.couriers.steadfastFraudScore(phone)
        : await this.couriers.pathaoCustomerSuccess(phone);
    try {
      return source === 'steadfast' ? parseSteadfastScore(json) : parsePathaoSuccess(json);
    } catch (error) {
      if (error instanceof UnreadableCheckError) {
        this.logger.warn('fraud source answer unreadable', { source });
        throw new UnprocessableEntityException(`${SOURCE_NAME[source]}: ${error.message}`);
      }
      throw error;
    }
  }
}

function toDto(r: FraudCheck): FraudCheckDto {
  return {
    phone: r.phone,
    totalParcels: r.totalParcels,
    successParcels: r.successParcels,
    cancelledParcels: r.cancelledParcels,
    successRatio: r.successRatio,
    couriers: Array.isArray(r.couriers) ? (r.couriers as unknown as FraudCourierRow[]) : [],
    checkedAt: r.checkedAt.toISOString(),
  };
}
