import type { BkashMode } from '@ehans/shared';

/** bKash Tokenized Checkout v1.2.0-beta (glowy config/services.php base URLs). */
export const BKASH_BASE_URLS: Record<BkashMode, string> = {
  sandbox: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
  live: 'https://tokenized.pay.bka.sh/v1.2.0-beta',
};

const TIMEOUT_MS = 30_000;

export interface BkashCredentials {
  mode: BkashMode;
  username: string;
  password: string;
  appKey: string;
  appSecret: string;
}

/** bKash's own message (statusMessage / errorMessage), safe to show to staff. */
export class BkashError extends Error {
  constructor(
    message: string,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** "1080.00": bKash wants the amount as a string with two decimals. */
export const bkashAmount = (taka: number) => taka.toFixed(2);

/** bKash replies 200 with statusCode "0000" on success; anything else is an error. */
export function bkashFailure(status: number, body: Record<string, unknown>): string | null {
  const code = body.statusCode ?? body.errorCode;
  if (status >= 200 && status < 300 && (code === undefined || code === '0000')) return null;
  const message = [body.statusMessage, body.errorMessage, body.message, body.msg].find(
    (m) => typeof m === 'string' && m,
  );
  return (message as string | undefined) ?? `bKash request failed (HTTP ${status}).`;
}

/**
 * Thin client for the bKash Tokenized Checkout API (glowy App\Support\Bkash).
 * Flow: grant token → create payment (the shopper pays at bkashURL) → bKash redirects back →
 * execute payment → (query when in doubt). Refunds use the refund endpoint.
 */
export class BkashClient {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly creds: BkashCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private get base() {
    return BKASH_BASE_URLS[this.creds.mode];
  }

  private async post(path: string, body: object, headers: Record<string, string>) {
    let res: Response;
    try {
      res = await this.fetchImpl(this.base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BkashError('Could not reach bKash. Please try again.');
    }
    const json: unknown = await res.json().catch(() => ({}));
    const data = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
    return { status: res.status, data };
  }

  /** An id_token (bKash tokens live an hour; reused until shortly before that). */
  async grantToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const { status, data } = await this.post(
      '/tokenized/checkout/token/grant',
      { app_key: this.creds.appKey, app_secret: this.creds.appSecret },
      { username: this.creds.username, password: this.creds.password },
    );
    const token = typeof data.id_token === 'string' ? data.id_token : '';
    if (!token) throw new BkashError(bkashFailure(status, data) ?? 'bKash sign-in failed.', data);
    const life = Math.max(60, Number(data.expires_in ?? 3600) - 120);
    this.token = { value: token, expiresAt: Date.now() + life * 1000 };
    return token;
  }

  private async call(path: string, body: object): Promise<Record<string, unknown>> {
    const token = await this.grantToken();
    const { status, data } = await this.post(path, body, {
      Authorization: token,
      'X-APP-Key': this.creds.appKey,
    });
    const failure = bkashFailure(status, data);
    if (failure) {
      // an expired token: forget it so the next call signs in again
      if (status === 401) this.token = null;
      throw new BkashError(failure, data);
    }
    return data;
  }

  /** Starts a payment; the shopper pays at `bkashURL`. */
  async createPayment(p: { amount: number; invoice: string; payer: string; callbackURL: string }) {
    const data = await this.call('/tokenized/checkout/create', {
      mode: '0011',
      payerReference: p.payer,
      callbackURL: p.callbackURL,
      amount: bkashAmount(p.amount),
      currency: 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: p.invoice,
    });
    const paymentID = typeof data.paymentID === 'string' ? data.paymentID : '';
    const bkashURL = typeof data.bkashURL === 'string' ? data.bkashURL : '';
    if (!paymentID || !bkashURL) throw new BkashError('bKash could not start the payment.', data);
    return { paymentID, bkashURL };
  }

  /** Captures a payment the shopper authorised. */
  executePayment(paymentID: string) {
    return this.call('/tokenized/checkout/execute', { paymentID });
  }

  /** A payment's current state (when execute timed out or errored). */
  queryPayment(paymentID: string) {
    return this.call('/tokenized/checkout/payment/status', { paymentID });
  }

  /** Refunds (part of) a completed payment. */
  refund(p: { paymentID: string; trxID: string; amount: number; reason: string; sku: string }) {
    return this.call('/tokenized/checkout/payment/refund', {
      paymentID: p.paymentID,
      trxID: p.trxID,
      amount: bkashAmount(p.amount),
      sku: p.sku.slice(0, 255),
      reason: p.reason.slice(0, 255),
    });
  }
}
