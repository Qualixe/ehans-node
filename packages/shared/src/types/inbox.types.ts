/**
 * Inbox: Facebook Messenger, Instagram and WhatsApp messages in one place (Meta webhooks in,
 * Graph API replies out), plus the website's contact form. Meta allows a free-form reply for
 * 24 hours after the customer's last message; contact form messages are answered by phone,
 * WhatsApp or email.
 */

export const INBOX_CHANNELS = ['messenger', 'instagram', 'whatsapp', 'website'] as const;
export type InboxChannel = (typeof INBOX_CHANNELS)[number];
/** Channels that can be replied to from the Inbox (through Meta). */
export const INBOX_REPLY_CHANNELS: readonly InboxChannel[] = ['messenger', 'instagram', 'whatsapp'];
export const INBOX_CHANNEL_LABELS: Record<InboxChannel, string> = {
  messenger: 'Messenger',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  website: 'Contact form',
};

/** Meta's reply window after the customer's last message. */
export const INBOX_REPLY_WINDOW_MS = 24 * 3600_000;

export interface InboxAttachment {
  /** image | video | audio | file | sticker | location | … */
  type: string;
  url: string | null;
}

export interface InboxConversationRow {
  id: string;
  channel: InboxChannel;
  name: string | null;
  phone: string | null;
  lastText: string | null;
  lastMessageAt: string;
  lastInboundAt: string | null;
  unread: number;
  /** first message from this customer on this channel */
  createdAt: string;
}

export interface InboxMessageDto {
  id: string;
  direction: 'in' | 'out';
  text: string | null;
  attachments: InboxAttachment[];
  /** received | sent | failed */
  status: string;
  error: string | null;
  sentByName: string | null;
  createdAt: string;
}

export interface InboxListPage {
  items: InboxConversationRow[];
  counts: { all: number; unread: number } & Record<InboxChannel, number>;
  /** conversations with unread messages, per channel (the tab badges) */
  unreadBy: Record<InboxChannel, number>;
  /** which channels are connected in Settings → Inbox */
  connected: Record<InboxChannel, boolean>;
}

export interface InboxThread {
  conversation: InboxConversationRow;
  messages: InboxMessageDto[];
  /** WhatsApp: the customer's orders by phone (a quick look before replying) */
  orders: number;
}

/** Settings → Inbox (secrets never sent back, only "••••last4"). */
export interface InboxSettingsView {
  appSecretHint: string | null;
  /** paste into Meta's webhook setup together with the callback URL */
  verifyToken: string;
  messenger: { enabled: boolean; pageId: string; pageTokenHint: string | null };
  instagram: { enabled: boolean; accountId: string };
  whatsapp: { enabled: boolean; phoneNumberId: string; tokenHint: string | null };
}

export interface InboxSettingsInput {
  /** empty = keep */
  appSecret?: string | null;
  messenger: { enabled: boolean; pageId: string; pageToken?: string | null };
  instagram: { enabled: boolean; accountId: string };
  whatsapp: { enabled: boolean; phoneNumberId: string; token?: string | null };
}
