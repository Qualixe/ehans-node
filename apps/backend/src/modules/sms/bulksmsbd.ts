/**
 * BulkSMSBD HTTP API (bulksmsbd.net): send = POST /api/smsapi with api_key, senderid, type,
 * number, message; JSON reply `{ response_code: 202, ... }` when accepted. Balance =
 * GET /api/getBalanceApi?api_key=…
 */
export const BULKSMSBD_SEND_URL = 'https://bulksmsbd.net/api/smsapi';
export const BULKSMSBD_BALANCE_URL = 'https://bulksmsbd.net/api/getBalanceApi';
export const BULKSMSBD_ACCEPTED = 202;

/** The gateway's error codes, in words staff can act on. */
const ERRORS: Record<number, string> = {
  1001: 'Invalid phone number.',
  1002: 'The sender ID is wrong or disabled.',
  1003: 'Some required fields are missing.',
  1005: 'BulkSMSBD internal error. Try again later.',
  1006: 'Your SMS balance has expired.',
  1007: 'Not enough SMS balance. Recharge your BulkSMSBD account.',
  1011: 'BulkSMSBD account not found (check the API key).',
  1012: 'Masking SMS must be sent in Bengali.',
  1013: 'No gateway found for this sender ID and API key.',
  1014: 'Sender type not found for this sender ID.',
  1015: 'The sender ID has no valid gateway.',
  1016: 'No active price set for this sender type.',
  1017: 'No price set for this sender type.',
  1018: 'Your BulkSMSBD account is disabled.',
  1019: 'This sender type is disabled for your account.',
  1020: 'Parent account not found.',
  1021: 'Parent account has no active price.',
  1031: 'Your BulkSMSBD account is not verified.',
  1032: "This server's IP is not whitelisted in BulkSMSBD (or turn IP whitelisting off).",
};

export interface GatewayReply {
  ok: boolean;
  code: number | null;
  error: string | null;
}

/** Reads the send reply; anything but response_code 202 is a failure. */
export function parseSendReply(httpStatus: number, json: unknown): GatewayReply {
  const body = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
  const raw = body.response_code;
  const code = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (code === BULKSMSBD_ACCEPTED) return { ok: true, code, error: null };
  if (Number.isFinite(code)) {
    const text = typeof body.error_message === 'string' ? body.error_message.trim() : '';
    return { ok: false, code, error: ERRORS[code] ?? (text || `BulkSMSBD error ${code}.`) };
  }
  return {
    ok: false,
    code: null,
    error: `Unexpected reply from BulkSMSBD (HTTP ${httpStatus}).`,
  };
}

/** Balance reply: `{ balance: 123.45 }` (number or string); null when it isn't there. */
export function parseBalance(json: unknown): number | null {
  const body = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
  const raw = body.balance;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** 01XXXXXXXXX / +8801… / 8801… → 8801XXXXXXXXX; null when it isn't a BD mobile number. */
export function gatewayNumber(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  const local = digits.startsWith('880') ? digits.slice(2) : digits;
  return /^01[3-9]\d{8}$/.test(local) ? `88${local}` : null;
}
