import { randomBytes } from 'node:crypto';
import type { SmsGatewayId } from '@ehans/shared';
import type { GatewayReply } from './bulksmsbd.js';

/**
 * The other SMS companies (Marketing → SMS gateway). Each builds its own request from the
 * provider's published HTTP API and reads its reply into `GatewayReply`:
 *  - Alpha SMS (sms.net.bd): POST https://api.sms.net.bd/sendsms api_key, msg, to[, sender_id]
 *    → { error: 0, msg, data: { request_id } }
 *  - SSL Wireless: POST https://smsplus.sslwireless.com/api/v3/send-sms (JSON) api_token, sid,
 *    msisdn, sms, csms_id → { status: "SUCCESS", status_code: 200, error_message }
 *  - Green Web: POST https://api.greenweb.com.bd/api.php?json token, to, message
 *    → [{ to, status: "SENT", statusmsg }]
 *  - MiM SMS: POST https://api.mimsms.com/api/SmsSending/SMS (JSON) UserName, ApiKey,
 *    MobileNumber, SenderName, TransactionType "T", Message → { statusCode: "200", status, … }
 *  - REVE: GET https://smpp.revesms.com:7790/sendtext apikey, secretkey, callerID, toUser,
 *    messageContent → { Status: "0", Text: "ACCEPTD", Message_ID }
 *  - Twilio: POST https://api.twilio.com/2010-04-01/Accounts/{SID}/Messages.json (Basic auth)
 *    To, From, Body → 201 { sid, status }
 */
export type GatewayCreds = Record<string, string | null | undefined>;

const TIMEOUT_MS = 15_000;
const ALPHA_SEND = 'https://api.sms.net.bd/sendsms';
const ALPHA_BALANCE = 'https://api.sms.net.bd/user/balance/';
const SSL_SEND = 'https://smsplus.sslwireless.com/api/v3/send-sms';
const GREENWEB_SEND = 'https://api.greenweb.com.bd/api.php?json';
const MIMSMS_SEND = 'https://api.mimsms.com/api/SmsSending/SMS';
const REVE_SEND = 'https://smpp.revesms.com:7790/sendtext';
const TWILIO_API = 'https://api.twilio.com/2010-04-01/Accounts';

const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const text = (v: unknown): string =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
const fail = (name: string, message: string, code: number | null = null): GatewayReply => ({
  ok: false,
  code,
  error: `${name}: ${message}`.slice(0, 300),
});
const done: GatewayReply = { ok: true, code: null, error: null };

// ---------------------------------------------------------------- reply readers (unit tested)

export function readAlpha(json: unknown): GatewayReply {
  const b = obj(json);
  const code = Number(b.error);
  if (code === 0) return done;
  return fail('Alpha SMS', text(b.msg) || 'not sent', Number.isFinite(code) ? code : null);
}

export function readSsl(json: unknown): GatewayReply {
  const b = obj(json);
  if (text(b.status).toUpperCase() === 'SUCCESS' || Number(b.status_code) === 200) return done;
  const code = Number(b.status_code);
  return fail(
    'SSL Wireless',
    text(b.error_message) || text(b.status) || 'not sent',
    Number.isFinite(code) ? code : null,
  );
}

export function readGreenweb(json: unknown): GatewayReply {
  const rows = Array.isArray(json) ? json.map(obj) : [obj(json)];
  if (rows.some((r) => text(r.status).toUpperCase() === 'SENT')) return done;
  const r = rows[0] ?? {};
  return fail('Green Web', text(r.statusmsg) || text(r.status) || 'not sent');
}

export function readMimsms(json: unknown): GatewayReply {
  const b = obj(json);
  if (text(b.statusCode) === '200' || text(b.status).toLowerCase() === 'success') return done;
  const code = Number(b.statusCode);
  return fail(
    'MiM SMS',
    text(b.responseResult) || text(b.status) || 'not sent',
    Number.isFinite(code) ? code : null,
  );
}

export function readReve(json: unknown): GatewayReply {
  const b = obj(json);
  if (text(b.Status) === '0') return done;
  const code = Number(b.Status);
  return fail('REVE', text(b.Text) || 'not sent', Number.isFinite(code) ? code : null);
}

export function readTwilio(httpStatus: number, json: unknown): GatewayReply {
  const b = obj(json);
  if (httpStatus >= 200 && httpStatus < 300 && text(b.sid)) return done;
  const code = Number(b.code);
  return fail(
    'Twilio',
    text(b.message) || `HTTP ${httpStatus}`,
    Number.isFinite(code) ? code : null,
  );
}

/** Every field the gateway needs is filled in (optional ones may be empty). */
export function gatewayComplete(
  id: Exclude<SmsGatewayId, 'bulksmsbd'>,
  creds: GatewayCreds,
): boolean {
  const need: Record<Exclude<SmsGatewayId, 'bulksmsbd'>, string[]> = {
    alpha: ['apiKey'],
    ssl: ['apiToken', 'sid'],
    greenweb: ['token'],
    mimsms: ['username', 'apiKey', 'senderName'],
    reve: ['apiKey', 'secretKey', 'callerId'],
    twilio: ['accountSid', 'authToken', 'from'],
  };
  return need[id].every((k) => !!creds[k]?.trim());
}

// ---------------------------------------------------------------- sending

async function call(url: string, init: RequestInit): Promise<{ status: number; json: unknown }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const raw = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    json = raw;
  }
  return { status: res.status, json };
}

const form = (data: Record<string, string>) => ({
  method: 'POST',
  headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(data),
});
const jsonPost = (data: object) => ({
  method: 'POST',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});

/** Sends one SMS through `id`. `number` is 8801XXXXXXXXX. Never throws. */
export async function sendVia(
  id: Exclude<SmsGatewayId, 'bulksmsbd'>,
  c: GatewayCreds,
  number: string,
  message: string,
): Promise<GatewayReply> {
  const names: Record<typeof id, string> = {
    alpha: 'Alpha SMS',
    ssl: 'SSL Wireless',
    greenweb: 'Green Web',
    mimsms: 'MiM SMS',
    reve: 'REVE',
    twilio: 'Twilio',
  };
  try {
    switch (id) {
      case 'alpha': {
        const r = await call(
          ALPHA_SEND,
          form({
            api_key: c.apiKey ?? '',
            msg: message,
            to: number,
            ...(c.senderId ? { sender_id: c.senderId } : {}),
          }),
        );
        return readAlpha(r.json);
      }
      case 'ssl': {
        const r = await call(
          SSL_SEND,
          jsonPost({
            api_token: c.apiToken,
            sid: c.sid,
            msisdn: number,
            sms: message,
            // unique per message (max 20 characters)
            csms_id: randomBytes(8).toString('hex'),
          }),
        );
        return readSsl(r.json);
      }
      case 'greenweb': {
        const r = await call(GREENWEB_SEND, form({ token: c.token ?? '', to: number, message }));
        return readGreenweb(r.json);
      }
      case 'mimsms': {
        const r = await call(
          MIMSMS_SEND,
          jsonPost({
            UserName: c.username,
            ApiKey: c.apiKey,
            MobileNumber: number,
            SenderName: c.senderName,
            TransactionType: 'T',
            CampaignId: 'null',
            Message: message,
          }),
        );
        return readMimsms(r.json);
      }
      case 'reve': {
        const q = new URLSearchParams({
          apikey: c.apiKey ?? '',
          secretkey: c.secretKey ?? '',
          callerID: c.callerId ?? '',
          toUser: number,
          messageContent: message,
        });
        const r = await call(`${REVE_SEND}?${q.toString()}`, { method: 'GET' });
        return readReve(r.json);
      }
      case 'twilio': {
        const sid = c.accountSid ?? '';
        const r = await call(`${TWILIO_API}/${encodeURIComponent(sid)}/Messages.json`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${Buffer.from(`${sid}:${c.authToken ?? ''}`).toString('base64')}`,
          },
          body: new URLSearchParams({ To: `+${number}`, From: c.from ?? '', Body: message }),
        });
        return readTwilio(r.status, r.json);
      }
    }
  } catch {
    return fail(names[id], 'could not reach the server. Try again.');
  }
}

/** Alpha SMS balance (taka); null when it can't be read. */
export async function alphaBalance(apiKey: string): Promise<number | null> {
  try {
    const r = await call(`${ALPHA_BALANCE}?api_key=${encodeURIComponent(apiKey)}`, {
      method: 'GET',
    });
    const b = obj(r.json);
    if (Number(b.error) !== 0) return null;
    const n = Number(obj(b.data).balance);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
