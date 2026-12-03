import { constants, privateDecrypt, publicEncrypt, randomBytes, sign } from 'node:crypto';
import type { BkashMode } from '@ehans/shared';

/** Nagad merchant checkout API (v-0.2.0). */
export const NAGAD_BASE_URLS: Record<BkashMode, string> = {
  sandbox: 'http://sandbox.mynagad.com:10080/remote-payment-gateway-1.0/api/dfs',
  live: 'https://api.mynagad.com/api/dfs',
};

const TIMEOUT_MS = 30_000;

export interface NagadCredentials {
  mode: BkashMode;
  merchantId: string;
  merchantNumber: string;
  /** the merchant's private key (PEM, or just the base64 body) */
  privateKey: string;
  /** Nagad's public key (PEM, or just the base64 body) */
  publicKey: string;
}

/** Nagad's own message, safe to show to staff. */
export class NagadError extends Error {
  constructor(
    message: string,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** Keys are often pasted as the bare base64 body: wrap it as PEM. */
export function pem(key: string, kind: 'PRIVATE' | 'PUBLIC'): string {
  const trimmed = key.trim();
  if (trimmed.includes('-----BEGIN')) return trimmed;
  const body = trimmed.replace(/\s+/g, '').replace(/(.{64})/g, '$1\n');
  return `-----BEGIN ${kind} KEY-----\n${body}\n-----END ${kind} KEY-----`;
}

/** "20261201103015" in Dhaka time (Nagad's dateTime format). */
export function nagadDateTime(now = new Date()): string {
  const d = new Date(now.getTime() + 6 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

const message = (body: Record<string, unknown>, status: number) =>
  ([body.message, body.reason, body.status].find((m) => typeof m === 'string' && m) as
    string | undefined) ?? `Nagad request failed (HTTP ${status}).`;

/**
 * Nagad checkout: initialize (sensitive data encrypted with Nagad's public key and signed with
 * the merchant's private key) → complete (amount + challenge) → the shopper pays at callBackUrl
 * → Nagad redirects back → verify by payment reference.
 */
export class NagadClient {
  constructor(
    private readonly creds: NagadCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private get base() {
    return NAGAD_BASE_URLS[this.creds.mode];
  }

  private encrypt(data: object): string {
    return publicEncrypt(
      { key: pem(this.creds.publicKey, 'PUBLIC'), padding: constants.RSA_PKCS1_PADDING },
      Buffer.from(JSON.stringify(data)),
    ).toString('base64');
  }

  private signature(data: object): string {
    return sign(
      'sha256',
      Buffer.from(JSON.stringify(data)),
      pem(this.creds.privateKey, 'PRIVATE'),
    ).toString('base64');
  }

  private decrypt(b64: string): Record<string, unknown> {
    const plain = privateDecrypt(
      { key: pem(this.creds.privateKey, 'PRIVATE'), padding: constants.RSA_PKCS1_PADDING },
      Buffer.from(b64, 'base64'),
    ).toString('utf8');
    return JSON.parse(plain) as Record<string, unknown>;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    ip: string,
    body?: object,
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    let res: Response;
    try {
      res = await this.fetchImpl(this.base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-KM-Api-Version': 'v-0.2.0',
          'X-KM-IP-V4': ip,
          'X-KM-Client-Type': 'PC_WEB',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new NagadError('Could not reach Nagad. Please try again.');
    }
    const json: unknown = await res.json().catch(() => ({}));
    const data = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
    return { status: res.status, data };
  }

  /** Starts a payment for `orderId` (our order number); the shopper pays at the returned URL. */
  async createPayment(p: {
    orderId: string;
    amount: number;
    callbackURL: string;
    ip: string;
  }): Promise<{ paymentRefId: string; url: string }> {
    const datetime = nagadDateTime();
    const init = {
      merchantId: this.creds.merchantId,
      datetime,
      orderId: p.orderId,
      challenge: randomBytes(20).toString('hex'),
    };
    const first = await this.request(
      'POST',
      `/check-out/initialize/${encodeURIComponent(this.creds.merchantId)}/${encodeURIComponent(p.orderId)}?purpose=ECOM_TXN`,
      p.ip,
      {
        accountNumber: this.creds.merchantNumber,
        dateTime: datetime,
        sensitiveData: this.encrypt(init),
        signature: this.signature(init),
      },
    );
    if (typeof first.data.sensitiveData !== 'string') {
      throw new NagadError(message(first.data, first.status), first.data);
    }
    let accepted: Record<string, unknown>;
    try {
      accepted = this.decrypt(first.data.sensitiveData);
    } catch {
      throw new NagadError('Nagad replied with data our keys cannot read. Check the keys.');
    }
    const paymentRefId =
      typeof accepted.paymentReferenceId === 'string' ? accepted.paymentReferenceId : '';
    const challenge = typeof accepted.challenge === 'string' ? accepted.challenge : '';
    if (!paymentRefId || !challenge) throw new NagadError('Nagad could not start the payment.');

    const order = {
      merchantId: this.creds.merchantId,
      orderId: p.orderId,
      currencyCode: '050',
      amount: p.amount.toFixed(2),
      challenge,
    };
    const second = await this.request(
      'POST',
      `/check-out/complete/${encodeURIComponent(paymentRefId)}`,
      p.ip,
      {
        sensitiveData: this.encrypt(order),
        signature: this.signature(order),
        merchantCallbackURL: p.callbackURL,
        additionalMerchantInfo: {},
      },
    );
    const url = typeof second.data.callBackUrl === 'string' ? second.data.callBackUrl : '';
    if (second.data.status !== 'Success' || !url) {
      throw new NagadError(message(second.data, second.status), second.data);
    }
    return { paymentRefId, url };
  }

  /** The payment as Nagad reports it (status "Success" = paid). */
  async verify(paymentRefId: string): Promise<Record<string, unknown>> {
    const { status, data } = await this.request(
      'GET',
      `/verify/payment/${encodeURIComponent(paymentRefId)}`,
      '127.0.0.1',
    );
    if (status < 200 || status >= 300) throw new NagadError(message(data, status), data);
    return data;
  }
}

/** Nagad says this payment took exactly the amount asked. */
export function nagadCompleted(result: Record<string, unknown>, amount: number): boolean {
  return result.status === 'Success' && Number(result.amount) === amount;
}
