/**
 * Settings → Payments: online payment gateways. Today: bKash Tokenized Checkout (ported from
 * glowy's App\Support\Bkash). Cash on delivery is always available.
 */

export const BKASH_MODES = { sandbox: 'Sandbox (testing)', live: 'Live (real money)' } as const;
export type BkashMode = keyof typeof BKASH_MODES;

/** What the admin sees: secrets never leave the server, only whether they are set and a hint. */
export interface BkashSettingsView {
  enabled: boolean;
  mode: BkashMode;
  username: string;
  /** "••••1234" when saved, null when empty */
  passwordHint: string | null;
  appKeyHint: string | null;
  appSecretHint: string | null;
  /** every credential is filled in */
  complete: boolean;
}

export interface BkashSettingsInput {
  enabled: boolean;
  mode: BkashMode;
  username: string;
  /** empty = keep the saved value */
  password?: string | null;
  appKey?: string | null;
  appSecret?: string | null;
}

/** Nagad merchant API (Nagad gives the merchant ID, number and the RSA key pair). */
export interface NagadSettingsView {
  enabled: boolean;
  mode: BkashMode;
  merchantId: string;
  /** the merchant's Nagad account number (01XXXXXXXXX) */
  merchantNumber: string;
  privateKeyHint: string | null;
  publicKeyHint: string | null;
  complete: boolean;
}

export interface NagadSettingsInput {
  enabled: boolean;
  mode: BkashMode;
  merchantId: string;
  merchantNumber: string;
  /** the merchant's private key (PEM or the base64 body); empty = keep */
  privateKey?: string | null;
  /** Nagad's public key (PEM or the base64 body); empty = keep */
  publicKey?: string | null;
}

/** SSLCommerz (cards, mobile banking, internet banking on one hosted page). */
export interface SslcommerzSettingsView {
  enabled: boolean;
  mode: BkashMode;
  storeId: string;
  storePasswordHint: string | null;
  complete: boolean;
}

export interface SslcommerzSettingsInput {
  enabled: boolean;
  mode: BkashMode;
  storeId: string;
  /** empty = keep */
  storePassword?: string | null;
}

/**
 * "Send Money" payments (no gateway): the checkout shows the store's bKash / Nagad number, the
 * shopper sends the order total from their own app and types the TrxID; staff check it in the
 * app and mark the order paid (or not) on the order page. Stored in orders.payment_method.
 */
export const MANUAL_METHODS = ['bkash_manual', 'nagad_manual'] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number];
export const MANUAL_WALLETS: Record<
  ManualMethod,
  { key: 'bkash' | 'nagad'; label: string; bn: string }
> = {
  bkash_manual: { key: 'bkash', label: 'bKash', bn: 'বিকাশ' },
  nagad_manual: { key: 'nagad', label: 'Nagad', bn: 'নগদ' },
};
export const isManualMethod = (m: string | null | undefined): m is ManualMethod =>
  (MANUAL_METHODS as readonly string[]).includes(m ?? '');

/** Kind of the store's wallet: decides "Send Money" (personal) or "Cash Out" / "Payment". */
export const MANUAL_ACCOUNT_KINDS = {
  personal: { label: 'Personal', bn: 'পার্সোনাল', action: 'Send Money' },
  agent: { label: 'Agent', bn: 'এজেন্ট', action: 'Cash Out' },
  merchant: { label: 'Merchant', bn: 'মার্চেন্ট', action: 'Payment' },
} as const;
export type ManualAccountKind = keyof typeof MANUAL_ACCOUNT_KINDS;

export interface ManualWallet {
  enabled: boolean;
  /** 01XXXXXXXXX */
  number: string;
  kind: ManualAccountKind;
}

/** Settings → Payments → Send Money (app_settings key `payments_manual`). */
export interface ManualPaymentSettings {
  bkash: ManualWallet;
  nagad: ManualWallet;
}

/** A bKash / Nagad transaction ID as the apps show it: 8–12 letters and digits. */
export const TRX_ID_PATTERN = /^[A-Z0-9]{8,12}$/;
/** Upper case, letters and digits only (what the TrxID box keeps while typing). */
export const cleanTrxId = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);

export interface PaymentSettingsView {
  bkash: BkashSettingsView;
  nagad: NagadSettingsView;
  sslcommerz: SslcommerzSettingsView;
  manual: ManualPaymentSettings;
  /** last 30 days of online-paid orders (all gateways) */
  stats: { paid: number; paidAmount: number; pending: number; failed: number; refunded: number };
}

/** GET /store/payments — which online payments checkout may offer. */
export interface PublicPaymentOptions {
  bkash: boolean;
  nagad: boolean;
  sslcommerz: boolean;
  /** Send Money wallets switched on (null = off) */
  manual: Record<'bkash' | 'nagad', { number: string; kind: ManualAccountKind } | null>;
}

/** Online gateways, as stored in orders.payment_method. */
export const ONLINE_METHODS = ['bkash', 'nagad', 'sslcommerz'] as const;
export type OnlineMethod = (typeof ONLINE_METHODS)[number];
export const ONLINE_METHOD_LABELS: Record<OnlineMethod, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  sslcommerz: 'Card / mobile banking (SSLCommerz)',
};

/** orders.payment_status for online payments (null for cash on delivery). */
export const PAYMENT_STATUSES = {
  pending: 'Waiting for payment',
  processing: 'Checking payment',
  paid: 'Paid',
  failed: 'Payment failed',
  cancelled: 'Payment cancelled',
  refunded: 'Refunded',
  /** Send Money: the shopper typed a TrxID; staff haven't checked it yet */
  unverified: 'TrxID to check',
} as const;
export type PaymentStatus = keyof typeof PAYMENT_STATUSES;

export type CheckoutPaymentMethod = 'cod' | OnlineMethod | ManualMethod;

/** Every orders.payment_method, as shown to staff and customers. */
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: 'Cash on delivery',
  cash: 'Cash',
  card: 'Card',
  bkash: 'bKash',
  nagad: 'Nagad',
  sslcommerz: 'Card / mobile banking',
  bkash_manual: 'bKash (Send Money)',
  nagad_manual: 'Nagad (Send Money)',
};

/** The storefront callback route posts what bKash put on the return URL. */
export interface BkashCallbackRequest {
  paymentID: string;
  status: string;
}

/** Nagad's return URL (?payment_ref_id=…&status=Success|Aborted|Failed). */
export interface NagadCallbackRequest {
  paymentRefId: string;
  status: string;
}

/** SSLCommerz posts back tran_id (our order number), val_id and status. */
export interface SslcommerzCallbackRequest {
  tranId: string;
  valId?: string | null;
  status: string;
}

/** Where the shopper goes after paying: the confirmation page, or back to checkout with a message. */
export type PaymentCallbackResult = BkashCallbackResult;

/** Where the shopper goes after bKash: the confirmation page, or back to checkout with a message. */
export interface BkashCallbackResult {
  paid: boolean;
  number: string | null;
  token: string | null;
  message: string | null;
}

/** Admin order page: the bKash payment as bKash reports it. */
export interface OrderPaymentInfo {
  method: string;
  status: PaymentStatus | null;
  paymentId: string | null;
  trxId: string | null;
  account: string | null;
  canCheck: boolean;
  canRefund: boolean;
  /** Send Money: staff can mark the money received / not received */
  canConfirm: boolean;
  /** taka the shopper was asked to send (Send Money) */
  amount: number | null;
}

/** bKash at checkout: how much is paid now (percent of the total); the rest is cash on delivery. */
export const PAYMENT_PLANS = [50, 75, 100] as const;
export type PaymentPlan = (typeof PAYMENT_PLANS)[number];

/** Taka paid online for a plan (whole taka, rounded up; 100 = the whole total). */
export const advanceFor = (total: number, plan: PaymentPlan): number =>
  plan >= 100 ? total : Math.ceil((total * plan) / 100);
