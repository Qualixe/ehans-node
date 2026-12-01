import type { BkashMode } from '@ehans/shared';

/** SSLCommerz v4 (hosted payment page: cards, mobile banking, internet banking). */
export const SSLCOMMERZ_BASE_URLS: Record<BkashMode, string> = {
  sandbox: 'https://sandbox.sslcommerz.com',
  live: 'https://securepay.sslcommerz.com',
};

const TIMEOUT_MS = 30_000;

export interface SslcommerzCredentials {
  mode: BkashMode;
  storeId: string;
  storePassword: string;
}

/** SSLCommerz's own message, safe to show to staff. */
export class SslcommerzError extends Error {
  constructor(
    message: string,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/**
 * SSLCommerz: create a session (form POST) → the shopper pays at GatewayPageURL → SSLCommerz
 * posts back to our page → we validate the val_id server-to-server (or look the transaction up
 * by tran_id when the shopper never came back).
 */
export class SslcommerzClient {
  constructor(
    private readonly creds: SslcommerzCredentials,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private get base() {
    return SSLCOMMERZ_BASE_URLS[this.creds.mode];
  }

  private async send(url: string, init: RequestInit): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      res = await this.fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new SslcommerzError('Could not reach SSLCommerz. Please try again.');
    }
    const json: unknown = await res.json().catch(() => ({}));
    return (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
  }

  /** Starts a payment; `tranId` is our order number. */
  async createSession(p: {
    tranId: string;
    amount: number;
    returnUrl: string;
    customer: { name: string; phone: string; email: string | null; address: string; city: string };
    product: string;
  }): Promise<{ sessionKey: string; url: string }> {
    const back = (result: string) => {
      const u = new URL(p.returnUrl);
      u.searchParams.set('result', result);
      return u.toString();
    };
    const form = new URLSearchParams({
      store_id: this.creds.storeId,
      store_passwd: this.creds.storePassword,
      total_amount: p.amount.toFixed(2),
      currency: 'BDT',
      tran_id: p.tranId,
      success_url: back('success'),
      fail_url: back('fail'),
      cancel_url: back('cancel'),
      cus_name: p.customer.name.slice(0, 50),
      cus_email: p.customer.email || 'customer@example.com',
      cus_add1: p.customer.address.slice(0, 50),
      cus_city: p.customer.city.slice(0, 50),
      cus_country: 'Bangladesh',
      cus_phone: p.customer.phone,
      shipping_method: 'NO',
      num_of_item: '1',
      product_name: p.product.slice(0, 255) || 'Order',
      product_category: 'General',
      product_profile: 'general',
    });
    const data = await this.send(`${this.base}/gwprocess/v4/api.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const url = typeof data.GatewayPageURL === 'string' ? data.GatewayPageURL : '';
    const sessionKey = typeof data.sessionkey === 'string' ? data.sessionkey : '';
    if (data.status !== 'SUCCESS' || !url || !sessionKey) {
      const reason = typeof data.failedreason === 'string' ? data.failedreason : '';
      throw new SslcommerzError(reason || 'SSLCommerz could not start the payment.', data);
    }
    return { sessionKey, url };
  }

  /** Validates a returned payment by its val_id (status VALID / VALIDATED = paid). */
  validate(valId: string): Promise<Record<string, unknown>> {
    const q = new URLSearchParams({
      val_id: valId,
      store_id: this.creds.storeId,
      store_passwd: this.creds.storePassword,
      v: '1',
      format: 'json',
    });
    return this.send(`${this.base}/validator/api/validationserverAPI.php?${q}`, { method: 'GET' });
  }

  /** The paid transaction for our order number, if any (for shoppers who never came back). */
  async findByTranId(tranId: string): Promise<Record<string, unknown>> {
    const q = new URLSearchParams({
      tran_id: tranId,
      store_id: this.creds.storeId,
      store_passwd: this.creds.storePassword,
      format: 'json',
    });
    const data = await this.send(
      `${this.base}/validator/api/merchantTransIDvalidationAPI.php?${q}`,
      { method: 'GET' },
    );
    const list = Array.isArray(data.element) ? (data.element as Record<string, unknown>[]) : [];
    return list.find((t) => sslPaid(t)) ?? list[0] ?? {};
  }

  /** Signs in by asking for a transaction that doesn't exist (no payment is made). */
  async test(): Promise<void> {
    const q = new URLSearchParams({
      tran_id: `TEST-${Date.now()}`,
      store_id: this.creds.storeId,
      store_passwd: this.creds.storePassword,
      format: 'json',
    });
    const data = await this.send(
      `${this.base}/validator/api/merchantTransIDvalidationAPI.php?${q}`,
      { method: 'GET' },
    );
    // "DONE" = the store ID and password were accepted (no transaction is expected)
    if (data.APIConnect !== 'DONE') {
      throw new SslcommerzError(
        typeof data.APIConnect === 'string'
          ? `SSLCommerz refused the store ID or password (${data.APIConnect}).`
          : 'SSLCommerz did not answer.',
        data,
      );
    }
  }
}

const sslPaid = (t: Record<string, unknown>) => t.status === 'VALID' || t.status === 'VALIDATED';

/** SSLCommerz says this transaction took exactly the amount asked, in taka, for this order. */
export function sslcommerzCompleted(
  result: Record<string, unknown>,
  amount: number,
  tranId: string,
): boolean {
  return (
    sslPaid(result) &&
    result.tran_id === tranId &&
    (result.currency === undefined || result.currency === 'BDT') &&
    Number(result.amount) === amount
  );
}
