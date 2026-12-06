/** Settings → SMS (BulkSMSBD): order SMS to customers and manual messages from the order page. */

/** Automatic messages: one when the order is placed, then on these status changes. */
export const SMS_EVENTS = ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const;
export type SmsEvent = (typeof SMS_EVENTS)[number];

export const SMS_EVENT_LABELS: Record<SmsEvent, string> = {
  placed: 'Order placed (storefront)',
  confirmed: 'Order confirmed',
  shipped: 'Sent to courier / shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** What a log row was sent for. */
export type SmsKind = SmsEvent | 'manual' | 'test' | 'campaign' | 'otp';

export interface SmsTemplate {
  on: boolean;
  text: string;
}

/** Filled in each message (order SMS); `{store_name}` / `{phone}` work in manual ones too. */
export const SMS_PLACEHOLDERS = [
  '{name}',
  '{order}',
  '{total}',
  '{courier}',
  '{tracking}',
  '{store_name}',
  '{phone}',
] as const;

export const SMS_LIMITS = { text: 480, senderId: 20, apiKey: 200 } as const;

export const DEFAULT_SMS_TEMPLATES: Record<SmsEvent, SmsTemplate> = {
  placed: {
    on: true,
    text: 'Dear {name}, your order #{order} (Tk {total}) has been received. We will call you soon to confirm. - {store_name}',
  },
  confirmed: {
    on: true,
    text: 'Dear {name}, your order #{order} is confirmed. Total Tk {total}, cash on delivery. - {store_name}',
  },
  shipped: {
    on: true,
    text: 'Your order #{order} is on the way with {courier}. Tracking: {tracking}. Please keep Tk {total} ready. - {store_name}',
  },
  delivered: {
    on: false,
    text: 'Your order #{order} has been delivered. Thank you for shopping with {store_name}!',
  },
  cancelled: {
    on: false,
    text: 'Your order #{order} has been cancelled. Questions? Call {phone}. - {store_name}',
  },
};

/** What the admin sees: the key itself is never sent back, only its last 4 characters. */
/**
 * SMS companies the store can send through (Marketing → SMS gateway). One is active at a time;
 * BulkSMSBD keeps its own fields (apiKey / senderId) from before the others existed.
 */
export const SMS_GATEWAY_IDS = [
  'bulksmsbd',
  'alpha',
  'ssl',
  'greenweb',
  'mimsms',
  'reve',
  'twilio',
] as const;
export type SmsGatewayId = (typeof SMS_GATEWAY_IDS)[number];

export interface SmsGatewayField {
  key: string;
  label: string;
  /** a secret: never sent back, only "••••last4"; empty on save = keep */
  secret?: boolean;
  /** may be left empty */
  optional?: boolean;
  placeholder?: string;
}

export const SMS_GATEWAYS: Record<
  Exclude<SmsGatewayId, 'bulksmsbd'>,
  { name: string; color: string; fields: SmsGatewayField[]; note?: string }
> = {
  alpha: {
    name: 'Alpha SMS (sms.net.bd)',
    color: '#2F6DB0',
    fields: [
      { key: 'apiKey', label: 'API key', secret: true },
      { key: 'senderId', label: 'Sender ID', optional: true, placeholder: 'only if approved' },
    ],
  },
  ssl: {
    name: 'SSL Wireless',
    color: '#1F4E9C',
    fields: [
      { key: 'apiToken', label: 'API token', secret: true },
      { key: 'sid', label: 'SID' },
    ],
  },
  greenweb: {
    name: 'Green Web SMS',
    color: '#3E8E2E',
    fields: [{ key: 'token', label: 'Token', secret: true }],
  },
  mimsms: {
    name: 'MiM SMS',
    color: '#B0411E',
    fields: [
      { key: 'username', label: 'Username' },
      { key: 'apiKey', label: 'API key', secret: true },
      { key: 'senderName', label: 'Sender name' },
    ],
  },
  reve: {
    name: 'REVE SMS',
    color: '#6A55B5',
    fields: [
      { key: 'apiKey', label: 'API key', secret: true },
      { key: 'secretKey', label: 'Secret key', secret: true },
      { key: 'callerId', label: 'Caller ID' },
    ],
  },
  twilio: {
    name: 'Twilio',
    color: '#E5484D',
    fields: [
      { key: 'accountSid', label: 'Account SID' },
      { key: 'authToken', label: 'Auth token', secret: true },
      { key: 'from', label: 'From number', placeholder: '+1…' },
    ],
    note: 'International: check that Twilio delivers to Bangladeshi numbers on your account.',
  },
};

/** One extra gateway as the admin sees it (secrets as hints only). */
export interface SmsGatewayView {
  /** non-secret values as saved */
  values: Record<string, string>;
  /** secret fields: "••••last4" when saved */
  hints: Record<string, string | null>;
  complete: boolean;
}

export interface SmsSettingsView {
  /** the gateway that sends every SMS */
  provider: SmsGatewayId;
  gateways: Record<Exclude<SmsGatewayId, 'bulksmsbd'>, SmsGatewayView>;
  enabled: boolean;
  apiKeySet: boolean;
  apiKeyHint: string | null;
  senderId: string;
  templates: Record<SmsEvent, SmsTemplate>;
}

/** PUT body: an empty `apiKey` keeps the saved one. */
export interface SmsSettingsInput {
  enabled: boolean;
  apiKey?: string;
  senderId: string;
  templates: Record<SmsEvent, SmsTemplate>;
}

export interface SmsLogRow {
  id: string;
  phone: string;
  body: string;
  kind: SmsKind;
  ok: boolean;
  error: string | null;
  orderNumber: string | null;
  sentByName: string | null;
  createdAt: string;
}

export interface SmsOverview {
  settings: SmsSettingsView;
  /** null when the key is missing or the balance check failed */
  balance: number | null;
  recent: SmsLogRow[];
  sentToday: number;
  failedToday: number;
}

export interface SmsSendResult {
  ok: boolean;
  error: string | null;
}

/** SMS parts: 160 / 153 characters in plain text, 70 / 67 when the text has Bangla or emoji. */
export function smsParts(text: string): { unicode: boolean; parts: number; length: number } {
  // eslint-disable-next-line no-control-regex
  const unicode = /[^\x00-\x7F]/.test(text);
  const length = [...text].length;
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  const parts = length === 0 ? 0 : length <= single ? 1 : Math.ceil(length / multi);
  return { unicode, parts, length };
}

/** PUT /admin/sms/gateways/:id — values by field key (a secret left empty keeps the saved one). */
export interface SmsGatewayInput {
  values: Record<string, string>;
}
