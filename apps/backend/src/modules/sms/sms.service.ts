import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  type AdminUser,
  DEFAULT_SMS_TEMPLATES,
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

const TIMEOUT_MS = 15_000;
const DHAKA_OFFSET_MS = 6 * 3600_000;

/** Saved in app_settings key `sms`; the API key never leaves the server. */
interface StoredSms {
  enabled: boolean;
  apiKey: string | null;
  senderId: string;
  templates: Partial<Record<SmsEvent, SmsTemplate>>;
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

  async view(): Promise<SmsSettingsView> {
    const s = await this.stored();
    return {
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
    if (input.enabled && (!apiKey || !input.senderId.trim())) {
      throw new BadRequestException([
        'Add the API key and sender ID before switching order SMS on.',
      ]);
    }
    await this.settings.set<StoredSms>('sms', {
      enabled: input.enabled,
      apiKey,
      senderId: input.senderId.trim(),
      templates: input.templates,
    });
    this.logger.log('sms settings saved', {
      staffId: actor.id,
      enabled: input.enabled,
      keyChanged: apiKey !== current.apiKey,
    });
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

  /** Account balance in taka; null without a key or when BulkSMSBD can't be reached. */
  async balance(): Promise<number | null> {
    const { apiKey } = await this.stored();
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
  ): Promise<SmsSendResult> {
    const store = await this.settings.store();
    const body = fillSms(input.message.trim(), { store_name: store.name, phone: store.phone });
    if (!body) throw new BadRequestException(['Type a message.']);
    return this.send(input.phone, body, kind, input.orderNumber ?? null, actor);
  }

  /** Whether the gateway key and sender ID are saved. */
  async ready(): Promise<boolean> {
    const s = await this.stored();
    return !!s.apiKey && !!s.senderId;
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
      if (!s.enabled || !s.apiKey || !template.on || !template.text.trim()) return;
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

  /** Sends one SMS through BulkSMSBD and logs it (sent or not). */
  private async send(
    phone: string,
    body: string,
    kind: SmsKind,
    orderNumber: string | null,
    actor: AdminUser | null,
    /** what the log keeps when it differs from what is sent (codes hidden) */
    logBody?: string,
  ): Promise<SmsSendResult> {
    const s = await this.stored();
    const number = gatewayNumber(phone);
    let reply: GatewayReply;
    if (!number) reply = { ok: false, code: null, error: 'Not a Bangladeshi mobile number.' };
    else if (!s.apiKey || !s.senderId) {
      reply = { ok: false, code: null, error: 'Add the BulkSMSBD API key and sender ID first.' };
    } else reply = await this.post(s.apiKey, s.senderId, number, body);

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
