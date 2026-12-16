import { createPrivateKey, createSign } from 'node:crypto';

/**
 * Firebase Cloud Messaging HTTP v1 with a service account, using Node crypto only: a signed
 * JWT (RS256) is swapped for an OAuth access token, which sends one message per phone token.
 */

export interface ServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TIMEOUT_MS = 10_000;

/**
 * The JSON file from Firebase → Project settings → Service accounts → "Generate new private
 * key". Throws a message for the admin when it is not one.
 */
export function parseServiceAccount(text: string): ServiceAccount {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That is not the JSON key file. Paste the whole file Firebase downloaded.');
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const projectId = typeof o.project_id === 'string' ? o.project_id.trim() : '';
  const clientEmail = typeof o.client_email === 'string' ? o.client_email.trim() : '';
  const privateKey = typeof o.private_key === 'string' ? o.private_key : '';
  if (o.type !== 'service_account' || !projectId || !clientEmail || !privateKey) {
    throw new Error('This file is not a Firebase service account key (type "service_account").');
  }
  if (!/^[a-z0-9-]{4,40}$/.test(projectId))
    throw new Error('The project_id in the file is not valid.');
  if (!/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/.test(clientEmail)) {
    throw new Error('The client_email in the file is not a service account address.');
  }
  try {
    if (createPrivateKey(privateKey).asymmetricKeyType !== 'rsa') throw new Error('not rsa');
  } catch {
    throw new Error('The private_key in the file can not be read.');
  }
  return { projectId, clientEmail, privateKey };
}

const b64url = (v: Buffer | string) => Buffer.from(v).toString('base64url');

/** The JWT Google's token endpoint takes for a service account (valid one hour). */
export function signedJwt(sa: ServiceAccount, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: sa.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }),
  );
  const input = `${header}.${claims}`;
  const signature = createSign('RSA-SHA256').update(input).sign(sa.privateKey);
  return `${input}.${b64url(signature)}`;
}

export type SendResult = { ok: true } | { ok: false; gone: boolean; error: string };

export class FcmClient {
  private access: { token: string; until: number } | null = null;

  constructor(
    private readonly sa: ServiceAccount,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private async accessToken(): Promise<string> {
    if (this.access && this.access.until > Date.now()) return this.access.token;
    const res = await this.fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: signedJwt(this.sa),
      }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error_description?: string;
    };
    if (!res.ok || !body.access_token) {
      throw new Error(`Google refused the key: ${body.error_description ?? `HTTP ${res.status}`}`);
    }
    // renew a minute early
    this.access = {
      token: body.access_token,
      until: Date.now() + Math.max(60, (body.expires_in ?? 3600) - 60) * 1000,
    };
    return this.access.token;
  }

  /** A data message (the app draws the notification itself), high priority, kept a day. */
  async send(token: string, data: Record<string, string>): Promise<SendResult> {
    let access: string;
    try {
      access = await this.accessToken();
    } catch (e) {
      return { ok: false, gone: false, error: e instanceof Error ? e.message : 'No access token' };
    }
    try {
      const res = await this.fetchFn(
        `https://fcm.googleapis.com/v1/projects/${this.sa.projectId}/messages:send`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: { token, data, android: { priority: 'HIGH', ttl: '86400s' } },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (res.ok) return { ok: true };
      const body = (await res.json().catch(() => ({}))) as {
        error?: { message?: string; details?: { errorCode?: string }[] };
      };
      const code = body.error?.details?.find((d) => d.errorCode)?.errorCode ?? '';
      const message = body.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 401) this.access = null;
      // the app was uninstalled or the token replaced: drop it
      const gone =
        res.status === 404 ||
        code === 'UNREGISTERED' ||
        (res.status === 400 && /registration token/i.test(message));
      return { ok: false, gone, error: message };
    } catch (e) {
      return { ok: false, gone: false, error: e instanceof Error ? e.message : 'Network error' };
    }
  }
}
