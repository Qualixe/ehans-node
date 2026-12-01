import { createHmac, timingSafeEqual } from 'node:crypto';

/** Meta Graph API (Messenger, Instagram messaging, WhatsApp Cloud API). */
export const GRAPH = 'https://graph.facebook.com/v21.0';
const TIMEOUT_MS = 15_000;

export class MetaError extends Error {}

/** Meta signs every webhook: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, raw body). */
export function validSignature(
  raw: Buffer,
  header: string | undefined,
  appSecret: string,
): boolean {
  if (!header?.startsWith('sha256=') || !appSecret) return false;
  const expected = createHmac('sha256', appSecret).update(raw).digest();
  const given = Buffer.from(header.slice(7), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** "8801712345678" (WhatsApp wa_id) → "01712345678"; other numbers are kept as sent. */
export const localPhone = (waId: string) => waId.replace(/^\+?88(?=01\d{9}$)/, '');

async function call(
  url: string,
  init: { method: 'GET' | 'POST'; token: string; bearer?: boolean; body?: object },
  fetchImpl: typeof fetch,
): Promise<Record<string, unknown>> {
  const u = new URL(url);
  if (!init.bearer) u.searchParams.set('access_token', init.token);
  let res: Response;
  try {
    res = await fetchImpl(u, {
      method: init.method,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.bearer ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new MetaError('Could not reach Meta. Please try again.');
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || json.error) {
    const err = (json.error ?? {}) as Record<string, unknown>;
    const message = typeof err.message === 'string' ? err.message : `HTTP ${res.status}`;
    throw new MetaError(message);
  }
  return json;
}

/** Sends a text reply; returns the channel's message id. */
export async function sendText(
  channel: 'messenger' | 'instagram' | 'whatsapp',
  to: string,
  text: string,
  creds: {
    pageToken?: string;
    pageId?: string;
    accountId?: string;
    waToken?: string;
    phoneNumberId?: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  if (channel === 'whatsapp') {
    const json = await call(
      `${GRAPH}/${encodeURIComponent(creds.phoneNumberId ?? '')}/messages`,
      {
        method: 'POST',
        token: creds.waToken ?? '',
        bearer: true,
        body: {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: { body: text, preview_url: false },
        },
      },
      fetchImpl,
    );
    const first = Array.isArray(json.messages) ? (json.messages[0] as Record<string, unknown>) : {};
    return typeof first?.id === 'string' ? first.id : null;
  }
  // Messenger: the Page sends; Instagram: the Page's linked Instagram account sends
  const sender = channel === 'instagram' ? creds.accountId || 'me' : creds.pageId || 'me';
  const json = await call(
    `${GRAPH}/${encodeURIComponent(sender)}/messages`,
    {
      method: 'POST',
      token: creds.pageToken ?? '',
      body: { recipient: { id: to }, messaging_type: 'RESPONSE', message: { text } },
    },
    fetchImpl,
  );
  return typeof json.message_id === 'string' ? json.message_id : null;
}

/** The customer's name on Messenger / Instagram (best effort; null when Meta won't say). */
export async function profileName(
  channel: 'messenger' | 'instagram',
  id: string,
  pageToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const fields = channel === 'instagram' ? 'name,username' : 'first_name,last_name';
    const json = await call(
      `${GRAPH}/${encodeURIComponent(id)}?fields=${fields}`,
      { method: 'GET', token: pageToken },
      fetchImpl,
    );
    const name =
      channel === 'instagram'
        ? (json.name ?? json.username)
        : [json.first_name, json.last_name].filter(Boolean).join(' ');
    return typeof name === 'string' && name ? name.slice(0, 120) : null;
  } catch {
    return null;
  }
}

/** Checks a token works (no message is sent). */
export async function whoAmI(
  token: string,
  bearer: boolean,
  path = 'me',
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const json = await call(
    `${GRAPH}/${encodeURIComponent(path)}?fields=${path === 'me' ? 'name' : 'display_phone_number,verified_name'}`,
    { method: 'GET', token, bearer },
    fetchImpl,
  );
  const label = json.verified_name ?? json.name ?? json.display_phone_number;
  return typeof label === 'string' ? label : 'connected';
}

/** One message pulled out of a webhook delivery. */
export interface IncomingMessage {
  channel: 'messenger' | 'instagram' | 'whatsapp';
  /** the customer's id on the channel */
  customerId: string;
  /** our own reply echoed back (sent from Meta's inbox or by us) */
  echo: boolean;
  externalId: string | null;
  text: string | null;
  attachments: { type: string; url: string | null }[];
  at: Date;
  /** WhatsApp sends the profile name with the message */
  name: string | null;
}

const asObj = (v: unknown) =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
const asArr = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
const asStr = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** Reads a Meta webhook body into messages (deliveries, reads and other events are skipped). */
export function parseWebhook(body: unknown): IncomingMessage[] {
  const b = asObj(body);
  const out: IncomingMessage[] = [];
  if (b.object === 'page' || b.object === 'instagram') {
    const channel = b.object === 'page' ? 'messenger' : 'instagram';
    for (const entry of asArr(b.entry)) {
      for (const ev of asArr(asObj(entry).messaging)) {
        const e = asObj(ev);
        const message = asObj(e.message);
        if (!e.message || message.is_deleted) continue;
        const echo = message.is_echo === true;
        const customerId = asStr(asObj(echo ? e.recipient : e.sender).id);
        if (!customerId) continue;
        out.push({
          channel,
          customerId,
          echo,
          externalId: asStr(message.mid),
          text: asStr(message.text),
          attachments: asArr(message.attachments).map((a) => ({
            type: asStr(asObj(a).type) ?? 'file',
            url: asStr(asObj(asObj(a).payload).url),
          })),
          at: new Date(typeof e.timestamp === 'number' ? e.timestamp : Date.now()),
          name: null,
        });
      }
    }
  }
  if (b.object === 'whatsapp_business_account') {
    for (const entry of asArr(b.entry)) {
      for (const change of asArr(asObj(entry).changes)) {
        const value = asObj(asObj(change).value);
        const names = new Map(
          asArr(value.contacts).map((c) => [
            asStr(asObj(c).wa_id) ?? '',
            asStr(asObj(asObj(c).profile).name),
          ]),
        );
        for (const m of asArr(value.messages)) {
          const msg = asObj(m);
          const from = asStr(msg.from);
          if (!from) continue;
          const type = asStr(msg.type) ?? 'text';
          const media = asObj(msg[type]);
          out.push({
            channel: 'whatsapp',
            customerId: from,
            echo: false,
            externalId: asStr(msg.id),
            text:
              type === 'text'
                ? asStr(asObj(msg.text).body)
                : (asStr(media.caption) ??
                  (type === 'button' ? asStr(asObj(msg.button).text) : null)),
            // WhatsApp media needs a separate download with the token: shown by type only
            attachments: type === 'text' || type === 'button' ? [] : [{ type, url: null }],
            at: new Date(Number(msg.timestamp ?? 0) * 1000 || Date.now()),
            name: names.get(from) ?? null,
          });
        }
      }
    }
  }
  return out;
}

/** WhatsApp delivery reports for our own messages that failed. */
export function failedStatuses(body: unknown): { externalId: string; error: string }[] {
  const b = asObj(body);
  if (b.object !== 'whatsapp_business_account') return [];
  const out: { externalId: string; error: string }[] = [];
  for (const entry of asArr(b.entry)) {
    for (const change of asArr(asObj(entry).changes)) {
      for (const s of asArr(asObj(asObj(change).value).statuses)) {
        const st = asObj(s);
        if (st.status !== 'failed' || !asStr(st.id)) continue;
        const err = asObj(asArr(st.errors)[0]);
        out.push({
          externalId: asStr(st.id)!,
          error: (asStr(err.title) ?? asStr(err.message) ?? 'Not delivered').slice(0, 300),
        });
      }
    }
  }
  return out;
}
