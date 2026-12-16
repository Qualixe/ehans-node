import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  type AdminNotification,
  type AdminUser,
  INBOX_CHANNEL_LABELS,
  INBOX_CHANNELS,
  INBOX_REPLY_WINDOW_MS,
  type InboxAttachment,
  type InboxChannel,
  type InboxConversationRow,
  type InboxListPage,
  type InboxMessageDto,
  type InboxSettingsInput,
  type InboxSettingsView,
  type InboxThread,
} from '@ehans/shared';
import type { InboxConversation, InboxMessage } from '../../generated/prisma/client.js';
import { PushService } from '../push/push.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { OrderStatsService } from '../orders/order-stats.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  failedStatuses,
  type IncomingMessage,
  localPhone,
  MetaError,
  parseWebhook,
  profileName,
  sendText,
  validSignature,
  whoAmI,
} from './meta-graph.js';

/** app_settings key `inbox` (secrets never sent back). */
interface StoredInbox {
  appSecret: string | null;
  verifyToken: string;
  messenger: { enabled: boolean; pageId: string; pageToken: string | null };
  instagram: { enabled: boolean; accountId: string };
  whatsapp: { enabled: boolean; phoneNumberId: string; token: string | null };
}

const DEFAULTS: StoredInbox = {
  appSecret: null,
  verifyToken: '',
  messenger: { enabled: false, pageId: '', pageToken: null },
  instagram: { enabled: false, accountId: '' },
  whatsapp: { enabled: false, phoneNumberId: '', token: null },
};

const hint = (v: string | null) => (v ? `••••${v.slice(-4)}` : null);
const keep = (v: string | null | undefined, old: string | null) => v?.trim() || old;
const short = (s: string | null, n = 300) => (s ? s.replace(/\s+/g, ' ').trim().slice(0, n) : null);

/**
 * Inbox: Messenger, Instagram and WhatsApp in one place. Meta's webhook brings messages in
 * (signature checked against the app secret), staff reply from the admin through the Graph API.
 */
@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly orders: OrderStatsService,
    private readonly push: PushService,
  ) {}

  // ---------------------------------------------------------------- settings

  private async stored(): Promise<StoredInbox> {
    const s = await this.settings.get<StoredInbox>('inbox', DEFAULTS);
    const merged: StoredInbox = {
      ...DEFAULTS,
      ...s,
      messenger: { ...DEFAULTS.messenger, ...s.messenger },
      instagram: { ...DEFAULTS.instagram, ...s.instagram },
      whatsapp: { ...DEFAULTS.whatsapp, ...s.whatsapp },
    };
    // the token Meta's webhook setup must repeat back; made once, then kept
    if (!merged.verifyToken) {
      merged.verifyToken = randomBytes(18).toString('base64url');
      await this.settings.set('inbox', merged);
    }
    return merged;
  }

  async settingsView(): Promise<InboxSettingsView> {
    const s = await this.stored();
    return {
      appSecretHint: hint(s.appSecret),
      verifyToken: s.verifyToken,
      messenger: {
        enabled: s.messenger.enabled,
        pageId: s.messenger.pageId,
        pageTokenHint: hint(s.messenger.pageToken),
      },
      instagram: { enabled: s.instagram.enabled, accountId: s.instagram.accountId },
      whatsapp: {
        enabled: s.whatsapp.enabled,
        phoneNumberId: s.whatsapp.phoneNumberId,
        tokenHint: hint(s.whatsapp.token),
      },
    };
  }

  async saveSettings(input: InboxSettingsInput, actor: AdminUser): Promise<InboxSettingsView> {
    const s = await this.stored();
    const next: StoredInbox = {
      appSecret: keep(input.appSecret, s.appSecret),
      verifyToken: s.verifyToken,
      messenger: {
        enabled: input.messenger.enabled,
        pageId: input.messenger.pageId.trim(),
        pageToken: keep(input.messenger.pageToken, s.messenger.pageToken),
      },
      instagram: { enabled: input.instagram.enabled, accountId: input.instagram.accountId.trim() },
      whatsapp: {
        enabled: input.whatsapp.enabled,
        phoneNumberId: input.whatsapp.phoneNumberId.trim(),
        token: keep(input.whatsapp.token, s.whatsapp.token),
      },
    };
    const anyOn = next.messenger.enabled || next.instagram.enabled || next.whatsapp.enabled;
    if (anyOn && !next.appSecret) {
      throw new BadRequestException([
        'Add the Meta app secret first (it checks every message Meta sends).',
      ]);
    }
    if ((next.messenger.enabled || next.instagram.enabled) && !next.messenger.pageToken) {
      throw new BadRequestException(['Messenger and Instagram need the Page access token.']);
    }
    if (next.instagram.enabled && !next.instagram.accountId) {
      throw new BadRequestException(['Add the Instagram account ID.']);
    }
    if (next.whatsapp.enabled && (!next.whatsapp.phoneNumberId || !next.whatsapp.token)) {
      throw new BadRequestException(['WhatsApp needs the phone number ID and the access token.']);
    }
    await this.settings.set('inbox', next);
    this.logger.log('inbox settings saved', {
      staffId: actor.id,
      messenger: next.messenger.enabled,
      instagram: next.instagram.enabled,
      whatsapp: next.whatsapp.enabled,
    });
    return this.settingsView();
  }

  /** Checks the saved tokens with Meta (nothing is sent to customers). */
  async test(): Promise<string> {
    const s = await this.stored();
    const results: string[] = [];
    try {
      if (s.messenger.pageToken) {
        results.push(`Page: ${await whoAmI(s.messenger.pageToken, false)}`);
      }
      if (s.whatsapp.token && s.whatsapp.phoneNumberId) {
        results.push(`WhatsApp: ${await whoAmI(s.whatsapp.token, true, s.whatsapp.phoneNumberId)}`);
      }
    } catch (e) {
      throw new UnprocessableEntityException([
        `Meta: ${e instanceof Error ? e.message : 'no answer'}`,
      ]);
    }
    if (!results.length)
      throw new BadRequestException(['Save a Page token or WhatsApp token first.']);
    return `Connected. ${results.join(' · ')}`;
  }

  // ---------------------------------------------------------------- webhook

  /** Meta's webhook check: echo the challenge when the verify token matches. */
  async verify(mode: string, token: string, challenge: string): Promise<string | null> {
    const s = await this.stored();
    return mode === 'subscribe' && token && token === s.verifyToken ? challenge : null;
  }

  /** A webhook delivery: refused unless Meta signed it with our app secret. */
  async receive(
    raw: Buffer | undefined,
    signature: string | undefined,
    body: unknown,
  ): Promise<boolean> {
    const s = await this.stored();
    if (!raw || !s.appSecret || !validSignature(raw, signature, s.appSecret)) {
      this.logger.warn('inbox webhook with a bad signature');
      return false;
    }
    for (const m of parseWebhook(body)) {
      if (!this.channelOn(s, m.channel)) continue;
      await this.record(m, s).catch((e: unknown) =>
        this.logger.warn('inbox message not saved', {
          reason: e instanceof Error ? e.message : '',
        }),
      );
    }
    for (const f of failedStatuses(body)) {
      await this.prisma.inboxMessage.updateMany({
        where: { externalId: f.externalId },
        data: { status: 'failed', error: f.error },
      });
    }
    return true;
  }

  private channelOn(s: StoredInbox, channel: InboxChannel): boolean {
    // the contact form is always on (it is the website's own form)
    return channel === 'website' ? true : s[channel].enabled;
  }

  /**
   * A message from the website's contact form (ContentModule's MessagesService): one conversation
   * per phone number, so a customer's messages stay together. Subject and email go on top of the
   * message text. Answered by phone, WhatsApp or email (no reply through the Inbox).
   */
  async receiveWebsite(m: {
    name: string;
    phone: string;
    email: string | null;
    subject: string;
    message: string;
    at: Date;
  }): Promise<void> {
    const text = [`Subject: ${m.subject}`, m.email ? `Email: ${m.email}` : null, '', m.message]
      .filter((l) => l !== null)
      .join('\n');
    const conversation = await this.prisma.inboxConversation.upsert({
      where: { channel_externalId: { channel: 'website', externalId: m.phone } },
      create: {
        channel: 'website',
        externalId: m.phone,
        name: m.name,
        phone: m.phone,
        lastMessageAt: m.at,
        lastText: short(m.message),
        lastInboundAt: m.at,
        unread: 1,
      },
      update: {
        name: m.name,
        lastMessageAt: m.at,
        lastText: short(m.message),
        lastInboundAt: m.at,
        unread: { increment: 1 },
      },
    });
    await this.prisma.inboxMessage.create({
      data: {
        conversationId: conversation.id,
        direction: 'in',
        text: text.slice(0, 4000),
        status: 'received',
        createdAt: m.at,
      },
    });
    this.logger.log('contact form message in the inbox', { conversationId: conversation.id });
    this.push.message({
      conversationId: conversation.id,
      channel: 'website',
      name: m.name,
      text: `${m.subject}: ${m.message}`,
    });
  }

  private async record(m: IncomingMessage, s: StoredInbox): Promise<void> {
    if (m.externalId) {
      const seen = await this.prisma.inboxMessage.findUnique({
        where: { externalId: m.externalId },
        select: { id: true },
      });
      // a webhook retry, or the echo of a reply we sent ourselves
      if (seen) return;
    }
    const text = short(m.text, 4000);
    const preview = short(m.text) ?? (m.attachments.length ? `[${m.attachments[0]!.type}]` : null);
    const conversation = await this.prisma.inboxConversation.upsert({
      where: { channel_externalId: { channel: m.channel, externalId: m.customerId } },
      create: {
        channel: m.channel,
        externalId: m.customerId,
        name: m.name,
        phone: m.channel === 'whatsapp' ? localPhone(m.customerId) : null,
        lastMessageAt: m.at,
        lastText: preview,
        lastInboundAt: m.echo ? null : m.at,
        unread: m.echo ? 0 : 1,
      },
      update: {
        lastMessageAt: m.at,
        lastText: preview,
        ...(m.echo ? {} : { lastInboundAt: m.at, unread: { increment: 1 } }),
        ...(m.name ? { name: m.name } : {}),
      },
    });
    await this.prisma.inboxMessage.create({
      data: {
        conversationId: conversation.id,
        direction: m.echo ? 'out' : 'in',
        externalId: m.externalId,
        text,
        attachments: m.attachments.length ? m.attachments : undefined,
        status: m.echo ? 'sent' : 'received',
        // a reply typed in Meta's own inbox comes back as an echo
        sentByName: m.echo ? 'Meta inbox' : null,
        createdAt: m.at,
      },
    });
    if (!m.echo) {
      this.push.message({
        conversationId: conversation.id,
        channel: m.channel,
        name: conversation.name ?? m.name ?? null,
        text: preview,
      });
    }
    // Messenger / Instagram don't send the name: ask once
    if (!conversation.name && m.channel !== 'whatsapp' && s.messenger.pageToken) {
      const name = await profileName(m.channel, m.customerId, s.messenger.pageToken);
      if (name) {
        await this.prisma.inboxConversation.update({
          where: { id: conversation.id },
          data: { name },
        });
      }
    }
  }

  // ---------------------------------------------------------------- admin

  private static row(c: InboxConversation): InboxConversationRow {
    return {
      id: c.id,
      channel: c.channel as InboxChannel,
      name: c.name,
      phone: c.phone,
      lastText: c.lastText,
      lastMessageAt: c.lastMessageAt.toISOString(),
      lastInboundAt: c.lastInboundAt?.toISOString() ?? null,
      unread: c.unread,
      createdAt: c.createdAt.toISOString(),
    };
  }

  private static message(m: InboxMessage): InboxMessageDto {
    return {
      id: m.id,
      direction: m.direction === 'out' ? 'out' : 'in',
      text: m.text,
      attachments: Array.isArray(m.attachments)
        ? (m.attachments as unknown as InboxAttachment[])
        : [],
      status: m.status,
      error: m.error,
      sentByName: m.sentByName,
      createdAt: m.createdAt.toISOString(),
    };
  }

  async list(filter: {
    channel?: InboxChannel;
    q?: string;
    unread?: boolean;
  }): Promise<InboxListPage> {
    const term = filter.q?.trim();
    const where = {
      ...(filter.channel ? { channel: filter.channel } : {}),
      ...(filter.unread ? { unread: { gt: 0 } } : {}),
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: 'insensitive' as const } },
              { phone: { contains: term } },
              { lastText: { contains: term, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [rows, byChannel, unread, s] = await Promise.all([
      this.prisma.inboxConversation.findMany({
        where,
        orderBy: { lastMessageAt: 'desc' },
        take: 100,
      }),
      this.prisma.inboxConversation.groupBy({ by: ['channel'], _count: { _all: true } }),
      this.prisma.inboxConversation.groupBy({
        by: ['channel'],
        where: { unread: { gt: 0 } },
        _count: { _all: true },
      }),
      this.stored(),
    ]);
    const unreadBy = { messenger: 0, instagram: 0, whatsapp: 0, website: 0 };
    for (const g of unread) {
      if ((INBOX_CHANNELS as readonly string[]).includes(g.channel)) {
        unreadBy[g.channel as InboxChannel] = g._count._all;
      }
    }
    const counts = {
      all: 0,
      unread: unreadBy.messenger + unreadBy.instagram + unreadBy.whatsapp + unreadBy.website,
      messenger: 0,
      instagram: 0,
      whatsapp: 0,
      website: 0,
    };
    for (const g of byChannel) {
      if ((INBOX_CHANNELS as readonly string[]).includes(g.channel)) {
        counts[g.channel as InboxChannel] = g._count._all;
        counts.all += g._count._all;
      }
    }
    return {
      items: rows.map((c) => InboxService.row(c)),
      counts,
      unreadBy,
      connected: {
        messenger: s.messenger.enabled,
        instagram: s.instagram.enabled,
        whatsapp: s.whatsapp.enabled,
        website: true,
      },
    };
  }

  /** Opens a conversation (marks it read). */
  async thread(id: string): Promise<InboxThread> {
    const c = await this.prisma.inboxConversation.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Conversation not found');
    const [messages, orders] = await Promise.all([
      this.prisma.inboxMessage.findMany({
        where: { conversationId: id },
        orderBy: { createdAt: 'asc' },
        take: 300,
      }),
      c.phone ? this.orders.countByPhone(c.phone) : 0,
      c.unread
        ? this.prisma.inboxConversation.update({ where: { id }, data: { unread: 0 } })
        : null,
    ]);
    return {
      conversation: InboxService.row({ ...c, unread: 0 }),
      messages: messages.map((m) => InboxService.message(m)),
      orders,
    };
  }

  /** Sends a text reply on the conversation's channel (within Meta's 24-hour window). */
  async reply(id: string, text: string, actor: AdminUser): Promise<InboxMessageDto> {
    const c = await this.prisma.inboxConversation.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Conversation not found');
    const body = text.trim();
    if (!body) throw new BadRequestException(['Type a message first.']);
    const channel = c.channel as InboxChannel;
    const label = INBOX_CHANNEL_LABELS[channel];
    if (channel === 'website') {
      throw new UnprocessableEntityException([
        'Contact form messages are answered by phone, WhatsApp or email: use the buttons above.',
      ]);
    }
    if (!c.lastInboundAt || Date.now() - c.lastInboundAt.getTime() > INBOX_REPLY_WINDOW_MS) {
      throw new UnprocessableEntityException([
        `${label} only allows replies within 24 hours of the customer's last message. Call them instead, or wait until they write again.`,
      ]);
    }
    const s = await this.stored();
    if (!this.channelOn(s, channel)) {
      throw new UnprocessableEntityException([`${label} is switched off in Settings → Inbox.`]);
    }
    let externalId: string | null = null;
    let error: string | null = null;
    try {
      externalId = await sendText(channel, c.externalId, body, {
        pageToken: s.messenger.pageToken ?? undefined,
        pageId: s.messenger.pageId,
        accountId: s.instagram.accountId,
        waToken: s.whatsapp.token ?? undefined,
        phoneNumberId: s.whatsapp.phoneNumberId,
      });
    } catch (e) {
      error = (e instanceof MetaError ? e.message : 'Not sent').slice(0, 300);
    }
    const now = new Date();
    const [message] = await this.prisma.$transaction([
      this.prisma.inboxMessage.create({
        data: {
          conversationId: c.id,
          direction: 'out',
          externalId,
          text: body.slice(0, 4000),
          status: error ? 'failed' : 'sent',
          error,
          sentById: actor.id,
          sentByName: actor.name,
          createdAt: now,
        },
      }),
      this.prisma.inboxConversation.update({
        where: { id: c.id },
        data: { lastMessageAt: now, lastText: short(body), unread: 0 },
      }),
    ]);
    this.logger.log('inbox reply', {
      conversationId: c.id,
      channel,
      ok: !error,
      staffId: actor.id,
    });
    if (error) throw new UnprocessableEntityException([`${label}: ${error}`]);
    return InboxService.message(message);
  }

  /** Sidebar badge. */
  unreadCount(): Promise<number> {
    return this.prisma.inboxConversation.count({ where: { unread: { gt: 0 } } });
  }

  /** Bell feed: conversations with unread messages. */
  async unreadNotifications(limit = 10): Promise<AdminNotification[]> {
    const rows = await this.prisma.inboxConversation.findMany({
      where: { unread: { gt: 0 } },
      orderBy: { lastMessageAt: 'desc' },
      take: limit,
    });
    return rows.map((c) => ({
      id: `inbox:${c.id}:${c.lastMessageAt.getTime()}`,
      kind: 'inbox',
      title: `${INBOX_CHANNEL_LABELS[c.channel as InboxChannel] ?? 'Message'}: ${c.name ?? c.phone ?? 'Customer'}`,
      text: c.lastText ?? '',
      href: `/admin/inbox?c=${c.id}`,
      at: c.lastMessageAt.toISOString(),
    }));
  }
}
