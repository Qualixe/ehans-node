import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  type AdminSection,
  type AdminUser,
  type InboxChannel,
  INBOX_CHANNEL_LABELS,
  PUSH_MAX_DEVICES,
  type PushKind,
  type PushSettingsView,
  type PushTestResult,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StaffService } from '../auth/staff.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { FcmClient, parseServiceAccount, type ServiceAccount } from './fcm-client.js';

/** app_settings key "push": the Firebase service account (the private key never leaves the API). */
interface StoredPush {
  serviceAccount: ServiceAccount | null;
}
const DEFAULTS: StoredPush = { serviceAccount: null };

/** One notification: the app draws it from these (title, text, picture, what a tap opens). */
export interface PushNote {
  kind: PushKind;
  title: string;
  body: string;
  /** admin path a tap opens, e.g. /admin/inbox?c=<id> */
  href?: string;
  /** order number a tap opens */
  order?: string;
  /** /uploads/… or /assets/… picture shown large */
  image?: string | null;
  /** same tag = the newer notification replaces the older one */
  tag?: string;
}

const tk = (n: number) => `৳${n.toLocaleString('en-US')}`;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Push notifications to the admin app (Firebase Cloud Messaging). Modules call the helpers
 * (orderPlaced, message, review, comment) with `void`: sending runs in the background and never
 * fails or slows what triggered it. Each staff member gets only what their permissions show.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private client: { key: string; fcm: FcmClient } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly staff: StaffService,
  ) {}

  private async fcm(): Promise<FcmClient | null> {
    const sa = (await this.settings.get<StoredPush>('push', DEFAULTS)).serviceAccount;
    if (!sa) return null;
    const key = `${sa.clientEmail}:${sa.privateKey.length}:${sa.privateKey.slice(-40)}`;
    if (this.client?.key !== key) this.client = { key, fcm: new FcmClient(sa) };
    return this.client.fcm;
  }

  // ---------------------------------------------------------------- settings

  async view(): Promise<PushSettingsView> {
    const sa = (await this.settings.get<StoredPush>('push', DEFAULTS)).serviceAccount;
    return {
      configured: Boolean(sa),
      projectId: sa?.projectId ?? null,
      clientEmail: sa?.clientEmail ?? null,
      devices: await this.prisma.adminPushToken.count(),
    };
  }

  async save(text: string): Promise<PushSettingsView> {
    let sa: ServiceAccount;
    try {
      sa = parseServiceAccount(text);
    } catch (e) {
      throw new BadRequestException([e instanceof Error ? e.message : 'Not a key file.']);
    }
    await this.settings.set<StoredPush>('push', { serviceAccount: sa });
    this.client = null;
    this.logger.log('push key saved', { projectId: sa.projectId });
    return this.view();
  }

  async remove(): Promise<PushSettingsView> {
    await this.settings.set<StoredPush>('push', { serviceAccount: null });
    this.client = null;
    return this.view();
  }

  // ---------------------------------------------------------------- devices

  /** The app registers its token after sign-in (and when Firebase gives it a new one). */
  async register(userId: string, token: string, platform: string): Promise<void> {
    await this.prisma.adminPushToken.upsert({
      where: { token },
      create: { userId, token, platform },
      // the phone may now be signed in as someone else
      update: { userId, platform, lastSeenAt: new Date() },
    });
    const extra = await this.prisma.adminPushToken.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
      skip: PUSH_MAX_DEVICES,
      select: { id: true },
    });
    if (extra.length) {
      await this.prisma.adminPushToken.deleteMany({
        where: { id: { in: extra.map((t) => t.id) } },
      });
    }
  }

  /** Signing out on the phone stops its notifications. */
  async unregister(userId: string, token: string): Promise<void> {
    await this.prisma.adminPushToken.deleteMany({ where: { userId, token } });
  }

  /** "Send test" (Settings, or the app): to the signed-in admin's own phones. */
  async test(admin: AdminUser): Promise<PushTestResult> {
    const fcm = await this.fcm();
    const tokens = await this.prisma.adminPushToken.findMany({
      where: { userId: admin.id },
      select: { token: true },
    });
    if (!fcm)
      return { devices: tokens.length, sent: 0, error: 'Push notifications are not set up.' };
    if (!tokens.length) {
      return { devices: 0, sent: 0, error: 'Sign in to the admin app on your phone first.' };
    }
    const r = await this.sendAll(
      fcm,
      tokens.map((t) => t.token),
      {
        kind: 'test',
        title: '🔔 Notifications work',
        body: `Hi ${admin.name.split(' ')[0]}! New orders and messages will show up like this.`,
        tag: 'test',
      },
    );
    return { devices: tokens.length, sent: r.sent, error: r.sent ? null : r.error };
  }

  // ---------------------------------------------------------------- events

  /** A storefront order: Send Money ones ask staff to check the TrxID. */
  orderPlaced(o: {
    number: string;
    customerName: string;
    total: number;
    city: string | null;
    items: { name: string; quantity: number; image: string | null }[];
    /** Send Money: wallet label + TrxID typed by the shopper */
    sendMoney?: { wallet: string; trxId: string } | null;
    /** paid online (bKash / Nagad / card): label */
    paidWith?: string | null;
  }): void {
    const first = o.items[0];
    const what = first
      ? `${first.name} ×${first.quantity}${o.items.length > 1 ? ` +${o.items.length - 1} more` : ''}`
      : null;
    const who = [o.customerName, o.city].filter(Boolean).join(' · ');
    const note: PushNote = o.sendMoney
      ? {
          kind: 'payment',
          title: `💸 Check ${o.sendMoney.wallet} payment · ${tk(o.total)}`,
          body: `${who} · TrxID ${o.sendMoney.trxId}\nOrder #${o.number}${what ? ` · ${what}` : ''}`,
        }
      : {
          kind: 'order',
          title: `🛍️ New order · ${tk(o.total)}${o.paidWith ? ` · paid with ${o.paidWith}` : ''}`,
          body: [who, what].filter(Boolean).join('\n'),
        };
    this.notify('orders', {
      ...note,
      order: o.number,
      image: first?.image ?? null,
      tag: `order-${o.number}`,
    });
  }

  /** A customer wrote (Messenger / Instagram / WhatsApp / contact form). */
  message(m: {
    conversationId: string;
    channel: InboxChannel;
    name: string | null;
    text: string | null;
  }): void {
    this.notify('orders', {
      kind: 'message',
      title: `💬 ${m.name || 'New message'} · ${INBOX_CHANNEL_LABELS[m.channel]}`,
      body: cut(m.text?.trim() || 'Sent an attachment', 300),
      href: `/admin/inbox?c=${m.conversationId}`,
      tag: `chat-${m.conversationId}`,
    });
  }

  /** A product review waiting for approval. */
  review(r: {
    name: string;
    rating: number;
    title: string | null;
    body: string;
    product: string | null;
    image: string | null;
  }): void {
    this.notify('products', {
      kind: 'review',
      title: `${'⭐'.repeat(Math.min(5, Math.max(1, r.rating)))} New review${r.product ? ` · ${r.product}` : ''}`,
      body: cut(`${r.name}: ${r.title ? `${r.title}. ` : ''}${r.body}`, 300),
      href: '/admin/reviews',
      image: r.image,
    });
  }

  /** A blog comment waiting for approval. */
  comment(c: { name: string; body: string; post: string | null }): void {
    this.notify('content', {
      kind: 'comment',
      title: `📝 New comment${c.post ? ` · ${c.post}` : ''}`,
      body: cut(`${c.name}: ${c.body}`, 300),
      href: '/admin/comments',
    });
  }

  /** Everyone who can see [section] (owner always), in the background. */
  notify(section: AdminSection, note: PushNote): void {
    void this.deliver(section, note).catch((e: unknown) =>
      this.logger.warn('push not sent', { reason: e instanceof Error ? e.message : String(e) }),
    );
  }

  private async deliver(section: AdminSection, note: PushNote): Promise<void> {
    const fcm = await this.fcm();
    if (!fcm) return;
    const members = await this.staff.list();
    const ids = members
      .filter((m) => !m.accessPaused && !m.invitePending)
      .filter((m) => m.role === 'owner' || m.permissions[section] !== undefined)
      .map((m) => m.id);
    if (!ids.length) return;
    const tokens = await this.prisma.adminPushToken.findMany({
      where: { userId: { in: ids } },
      select: { token: true },
    });
    if (!tokens.length) return;
    const r = await this.sendAll(
      fcm,
      tokens.map((t) => t.token),
      note,
    );
    if (r.sent < tokens.length) {
      this.logger.warn('some pushes failed', { kind: note.kind, sent: r.sent, of: tokens.length });
    }
  }

  private async sendAll(
    fcm: FcmClient,
    tokens: string[],
    note: PushNote,
  ): Promise<{ sent: number; error: string | null }> {
    const data: Record<string, string> = { kind: note.kind, title: note.title, body: note.body };
    if (note.href) data.href = note.href;
    if (note.order) data.order = note.order;
    if (note.image) data.image = note.image;
    if (note.tag) data.tag = note.tag;
    let sent = 0;
    let error: string | null = null;
    const gone: string[] = [];
    for (const token of tokens) {
      const r = await fcm.send(token, data);
      if (r.ok) sent++;
      else {
        error = r.error;
        if (r.gone) gone.push(token);
      }
    }
    if (gone.length)
      await this.prisma.adminPushToken.deleteMany({ where: { token: { in: gone } } });
    return { sent, error };
  }
}
