import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  type AdminUser,
  DEFAULT_SMS_TEMPLATES,
  SMS_GATEWAYS,
  SMS_GATEWAY_IDS,
  type SmsGatewayId,
  type SmsGatewayView,
  SMS_EVENTS,
  type SmsEvent,
  type SmsKind,
  type SmsLogRow,
  type SmsOverview,
  type SmsSendResult,
  type SmsSettingsInput,
  type SmsSettingsView,
  type SmsTemplate,
} from '@ehans/shared';
import type { SmsMessage } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  BULKSMSBD_BALANCE_URL,
  BULKSMSBD_SEND_URL,
  gatewayNumber,
  type GatewayReply,
  parseBalance,
  parseSendReply,
} from './bulksmsbd.js';
import { alphaBalance, type GatewayCreds, gatewayComplete, sendVia } from './gateways.js';

type OtherGateway = Exclude<SmsGatewayId, 'bulksmsbd'>;
const OTHER_GATEWAYS = SMS_GATEWAY_IDS.filter((g): g is OtherGateway => g !== 'bulksmsbd');

const TIMEOUT_MS = 15_000;
const DHAKA_OFFSET_MS = 6 * 3600_000;

/** Saved in app_settings key `sms`; the API key never leaves the server. */
interface StoredSms {
  enabled: boolean;
  /** BulkSMSBD (the first gateway; its fields stay here) */
  apiKey: string | null;
  senderId: string;
  templates: Partial<Record<SmsEvent, SmsTemplate>>;
  /** the gateway that sends every SMS (missing = BulkSMSBD) */
  provider?: SmsGatewayId;
  /** the other gateways' fields, by gateway */
  gateways?: Partial<Record<OtherGateway, GatewayCreds>>;
}

const STORED_DEFAULTS: StoredSms = {
  enabled: false,
  apiKey: null,
  senderId: '',
  templates: DEFAULT_SMS_TEMPLATES,
};

/** What an order SMS needs to know about the order (passed in by the orders module). */
export interface SmsOrder {
  number: string;
  name: string;
  phone: string;
  total: number;
  courier?: string | null;
  tracking?: string | null;
}

/** Midnight today in Dhaka. */
const dhakaToday = (now = new Date()) => {
  const local = new Date(now.getTime() + DHAKA_OFFSET_MS);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - DHAKA_OFFSET_MS,
  );
};

/** `{name}`, `{order}`, … → values; unknown placeholders stay as typed. */
export function fillSms(text: string, values: Record<string, string>): string {
  return text.replace(/\{([a-z_]+)\}/g, (all, key: string) => values[key] ?? all);
}

/** Settings → SMS: BulkSMSBD gateway, automatic order SMS and manual messages, with a log. */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  private async stored(): Promise<StoredSms & { templates: Record<SmsEvent, SmsTemplate> }> {
    const s = await this.settings.get<StoredSms>('sms', STORED_DEFAULTS);
    const templates = Object.fromEntries(
      SMS_EVENTS.map((e) => [e, { ...DEFAULT_SMS_TEMPLATES[e], ...s.templates[e] }]),
    ) as Record<SmsEvent, SmsTemplate>;
    return { ...s, templates };
  }

  /** The active gateway, and whether it has everything it needs. */
  private active(s: StoredSms): { id: SmsGatewayId; complete: boolean } {
    const id = s.provider ?? 'bulksmsbd';
    if (id === 'bulksmsbd') return { id, complete: !!s.apiKey && !!s.senderId };
    return { id, complete: gatewayComplete(id, s.gateways?.[id] ?? {}) };
  }

  async view(): Promise<SmsSettingsView> {
    const s = await this.stored();
    const gateways = Object.fromEntries(
      OTHER_GATEWAYS.map((g) => {
        const creds = s.gateways?.[g] ?? {};
        const view: SmsGatewayView = { values: {}, hints: {}, complete: gatewayComplete(g, creds) };
        for (const f of SMS_GATEWAYS[g].fields) {
          const v = creds[f.key] ?? '';
          if (f.secret) view.hints[f.key] = v ? `••••${v.slice(-4)}` : null;
          else view.values[f.key] = v;
        }
        return [g, view];
      }),
    ) as SmsSettingsView['gateways'];
    return {
      provider: this.active(s).id,
      gateways,
      enabled: s.enabled,
      apiKeySet: !!s.apiKey,
      apiKeyHint: s.apiKey ? `••••${s.apiKey.slice(-4)}` : null,
      senderId: s.senderId,
      templates: s.templates,
    };
  }

  async save(input: SmsSettingsInput, actor: AdminUser): Promise<SmsSettingsView> {
    const current = await this.stored();
    const apiKey = input.apiKey?.trim() ? input.apiKey.trim() : current.apiKey;
    const next: StoredSms = {
      ...current,
      enabled: input.enabled,
      apiKey,
      senderId: input.senderId.trim(),
      templates: input.templates,
    };
    if (input.enabled && !this.active(next).complete) {
      throw new BadRequestException([
        'Connect the active SMS gateway (all its fields) before switching order SMS on.',
      ]);
    }
    await this.settings.set<StoredSms>('sms', next);
    this.logger.log('sms settings saved', {
      staffId: actor.id,
      enabled: input.enabled,
      keyChanged: apiKey !== current.apiKey,
    });
    return this.view();
  }

  /** Saves one of the other gateways' fields (a secret left empty keeps the saved one). */
  async saveGateway(
    id: OtherGateway,
    values: Record<string, string>,
    actor: AdminUser,
  ): Promise<SmsSettingsView> {
    const current = await this.stored();
    const old = current.gateways?.[id] ?? {};
    const creds: GatewayCreds = {};
    for (const f of SMS_GATEWAYS[id].fields) {
      const v = (values[f.key] ?? '').trim();
      if (v.length > 300) throw new BadRequestException([`${f.label} is too long.`]);
      creds[f.key] = f.secret ? v || old[f.key] || null : v || null;
    }
    const next: StoredSms = { ...current, gateways: { ...current.gateways, [id]: creds } };
    // the active gateway can't be left half filled while order SMS are on
    if (next.enabled && this.active(next).id === id && !this.active(next).complete) {
      throw new BadRequestException(['Fill in every field: this gateway sends your order SMS.']);
    }
    await this.settings.set<StoredSms>('sms', next);
    this.logger.log('sms gateway saved', { staffId: actor.id, gateway: id });
    return this.view();
  }

  /** Makes a connected gateway the one that sends every SMS. */
  async setProvider(id: SmsGatewayId, actor: AdminUser): Promise<SmsSettingsView> {
    const current = await this.stored();
    const next: StoredSms = { ...current, provider: id };
    if (!this.active(next).complete) {
      throw new BadRequestException(['Connect this gateway (all its fields) first.']);
    }
    await this.settings.set<StoredSms>('sms', next);
    this.logger.log('sms gateway switched', { staffId: actor.id, gateway: id });
    return this.view();
  }

  /** Removes the saved API key (and switches order SMS off). */
  async removeKey(actor: AdminUser): Promise<SmsSettingsView> {
    const current = await this.stored();
    await this.settings.set<StoredSms>('sms', { ...current, apiKey: null, enabled: false });
    this.logger.log('sms api key removed', { staffId: actor.id });
    return this.view();
  }

  async overview(): Promise<SmsOverview> {
    const today = dhakaToday();
    const [settings, balance, recent, sentToday, failedToday] = await Promise.all([
      this.view(),
      this.balance(),
      this.prisma.smsMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.smsMessage.count({ where: { ok: true, createdAt: { gte: today } } }),
      this.prisma.smsMessage.count({ where: { ok: false, createdAt: { gte: today } } }),
    ]);
    return { settings, balance, recent: recent.map(toRow), sentToday, failedToday };
  }

  /** The order page's SMS history. */
  async forOrder(orderNumber: string): Promise<SmsLogRow[]> {
    const rows = await this.prisma.smsMessage.findMany({
      where: { orderNumber },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return rows.map(toRow);
  }

  /** Account balance in taka (BulkSMSBD, Alpha SMS); null when it can't be read. */
  async balance(): Promise<number | null> {
    const s = await this.stored();
    const active = this.active(s).id;
    if (active === 'alpha') {
      const key = s.gateways?.alpha?.apiKey;
      return key ? alphaBalance(key) : null;
    }
    if (active !== 'bulksmsbd') return null;
    const { apiKey } = s;
    if (!apiKey) return null;
    try {
      const url = `${BULKSMSBD_BALANCE_URL}?api_key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      return parseBalance(await response.json().catch(() => null));
    } catch {
      this.logger.warn('bulksmsbd balance unreachable');
      return null;
    }
  }

  /** Staff message from the order page, or a test from Settings → SMS. */
  async sendManual(
    input: { phone: string; message: string; orderNumber?: string | null },
    kind: 'manual' | 'test',
    actor: AdminUser,
    /** a test through this gateway instead of the active one */
    gateway?: SmsGatewayId,
  ): Promise<SmsSendResult> {
    const store = await this.settings.store();
    const body = fillSms(input.message.trim(), { store_name: store.name, phone: store.phone });
    if (!body) throw new BadRequestException(['Type a message.']);
    return this.send(input.phone, body, kind, input.orderNumber ?? null, actor, undefined, gateway);
  }

  /** Whether the active gateway has everything it needs. */
  async ready(): Promise<boolean> {
    return this.active(await this.stored()).complete;
  }

  /**
   * Checkout phone code (Fraud & security OTP). The log keeps the message with the code hidden,
   * so nobody reading the SMS log can use it.
   */
  async sendOtp(phone: string, code: string): Promise<SmsSendResult> {
    const store = await this.settings.store();
    const body = `${store.name}: your order code is ${code}. It works for 10 minutes. Don't share it.`;
    return this.send(phone, body, 'otp', null, null, body.replace(code, '******'));
  }

  /** One message of a marketing campaign (the text is already filled in). */
  sendCampaign(phone: string, body: string, actor: AdminUser): Promise<SmsSendResult> {
    return this.send(phone, body, 'campaign', null, actor);
  }

  /** {store_name} and {phone} in a marketing message. */
  async fillStore(text: string): Promise<string> {
    const store = await this.settings.store();
    return fillSms(text.trim(), { store_name: store.name, phone: store.phone });
  }

  /**
   * Automatic order SMS. Never throws and never holds the caller up: call it with `void` after
   * the order is saved. Skipped when order SMS are off or this message is switched off.
   */
  async orderEvent(event: SmsEvent, order: SmsOrder): Promise<void> {
    try {
      const s = await this.stored();
      const template = s.templates[event];
      if (!s.enabled || !this.active(s).complete || !template.on || !template.text.trim()) return;
      const store = await this.settings.store();
      const body = fillSms(template.text, {
        name: order.name.trim().split(/\s+/)[0] ?? order.name,
        order: order.number,
        total: String(order.total),
        courier: order.courier ?? 'our courier',
        tracking: order.tracking ?? '-',
        store_name: store.name,
        phone: store.phone,
      });
      await this.send(order.phone, body, event, order.number, null);
    } catch (error) {
      this.logger.error('order sms failed', {
        event,
        orderNumber: order.number,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /** Sends one SMS through the active gateway (or `gateway`) and logs it (sent or not). */
  private async send(
    phone: string,
    body: string,
    kind: SmsKind,
    orderNumber: string | null,
    actor: AdminUser | null,
    /** what the log keeps when it differs from what is sent (codes hidden) */
    logBody?: string,
    gateway?: SmsGatewayId,
  ): Promise<SmsSendResult> {
    const s = await this.stored();
    const via = gateway ?? this.active(s).id;
    const number = gatewayNumber(phone);
    let reply: GatewayReply;
    if (!number) reply = { ok: false, code: null, error: 'Not a Bangladeshi mobile number.' };
    else if (via === 'bulksmsbd') {
      reply =
        !s.apiKey || !s.senderId
          ? { ok: false, code: null, error: 'Add the BulkSMSBD API key and sender ID first.' }
          : await this.post(s.apiKey, s.senderId, number, body);
    } else {
      const creds = s.gateways?.[via] ?? {};
      reply = gatewayComplete(via, creds)
        ? await sendVia(via, creds, number, body)
        : { ok: false, code: null, error: `${SMS_GATEWAYS[via].name}: fill in every field first.` };
    }

    await this.prisma.smsMessage.create({
      data: {
        phone: number ?? phone.slice(0, 20),
        body: (logBody ?? body).slice(0, 1000),
        kind,
        ok: reply.ok,
        error: reply.error?.slice(0, 300) ?? null,
        code: reply.code,
        orderNumber,
        sentById: actor?.id ?? null,
        sentByName: actor?.name ?? null,
      },
    });
    if (!reply.ok) this.logger.warn('sms not sent', { kind, orderNumber, code: reply.code });
    return { ok: reply.ok, error: reply.error };
  }

  private async post(
    apiKey: string,
    senderId: string,
    number: string,
    message: string,
  ): Promise<GatewayReply> {
    try {
      const response = await fetch(BULKSMSBD_SEND_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          api_key: apiKey,
          senderid: senderId,
          type: 'text',
          number,
          message,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return parseSendReply(response.status, await response.json().catch(() => null));
    } catch {
      return { ok: false, code: null, error: 'Could not reach BulkSMSBD. Try again.' };
    }
  }
}

function toRow(r: SmsMessage): SmsLogRow {
  return {
    id: r.id,
    phone: r.phone,
    body: r.body,
    kind: r.kind as SmsKind,
    ok: r.ok,
    error: r.error,
    orderNumber: r.orderNumber,
    sentByName: r.sentByName,
    createdAt: r.createdAt.toISOString(),
  };
}
