import type { ShippingZone } from '../delivery.js';
import type { ProductBundleDto } from './catalog.types.js';
import type { OrderStatusName } from './admin.types.js';
import type { AppliedCoupon } from './coupons.types.js';
import type { CheckoutPaymentMethod } from './payments.types.js';

/** Checkout order bump: a related product added to the same parcel at this much off. */
export const BUMP_DISCOUNT_PERCENT = 20;
/** Product form "Checkout offer" discount (empty = BUMP_DISCOUNT_PERCENT). */
export const BUMP_PERCENT_BOUNDS = { min: 1, max: 90 } as const;
/**
 * The bump price: `percent` off (default BUMP_DISCOUNT_PERCENT), rounded to the nearest 10 taka
 * (never free, never above).
 */
export const bumpPrice = (price: number, percent: number = BUMP_DISCOUNT_PERCENT): number => {
  const p = Math.round((price * (1 - percent / 100)) / 10) * 10;
  return p > 0 && p < price ? p : price;
};
/** The line under the order bump (Settings → Store settings `bumpNote`; empty = this). */
export const DEFAULT_BUMP_NOTE = 'একই পার্সেলে যাবে — আলাদা ডেলিভারি চার্জ নেই';
export const BUMP_NOTE_MAX = 120;
/**
 * The bump's line as shown: the offering product's own text (product form → Checkout offer),
 * else the store's text, else the default.
 */
export const bumpNote = (note: string | null | undefined, productNote?: string | null): string =>
  productNote?.trim() || note?.trim() || DEFAULT_BUMP_NOTE;

/**
 * Thank-you page offer: one related product added to the same (still pending) order at this much
 * off by default (Marketing → Discounts → Thank-you offer changes it).
 */
export const POST_PURCHASE_DISCOUNT_PERCENT = 50;
export const POST_OFFER_PERCENT_BOUNDS = { min: 5, max: 90 } as const;
/**
 * The thank-you offer price: `percent` off, rounded to the nearest 10 taka (never free, never
 * above). 0 = no extra discount: the regular price (the saving shown is the product's own).
 */
export const postPurchasePrice = (
  price: number,
  percent: number = POST_PURCHASE_DISCOUNT_PERCENT,
): number => {
  if (percent <= 0) return price;
  const p = Math.round((price * (1 - percent / 100)) / 10) * 10;
  return p > 0 && p < price ? p : price;
};

/** Marketing → Discounts → Thank-you offer (app_settings key `post_offer`). */
export interface PostOfferSettings {
  /** show the offer on the thank-you page */
  enabled: boolean;
  /**
   * percent off (POST_OFFER_PERCENT_BOUNDS); 0 = no extra discount: the offer is at the regular
   * price and shows the product's own saving (its Bundle & Save pack or compare-at price)
   */
  percent: number;
  /** always offer this product; null = automatic (the ordered products' checkout offer, …) */
  productId: string | null;
  /** let the shopper take one of the product's Bundle & Save packs too */
  packs: boolean;
  /** the badge above the product name; `{percent}` = the percent off (POST_OFFER_BADGE_MAX chars) */
  badge: string;
}

export const DEFAULT_POST_OFFER_BADGE = 'আপনার জন্য {percent}% ছাড়ে';
export const POST_OFFER_BADGE_MAX = 60;
/** The badge as shown: `{percent}` filled in; empty = the default text. */
export const postOfferBadge = (badge: string | null | undefined, percent: number): string =>
  (badge?.trim() || DEFAULT_POST_OFFER_BADGE).replaceAll('{percent}', String(percent));

/** Percent saved paying `total` instead of `compareAt` (whole percent, 0 when nothing is saved). */
export const savedPercent = (total: number, compareAt: number): number =>
  compareAt > total && compareAt > 0 ? Math.round(((compareAt - total) / compareAt) * 100) : 0;

export const DEFAULT_POST_OFFER_SETTINGS: PostOfferSettings = {
  enabled: true,
  percent: POST_PURCHASE_DISCOUNT_PERCENT,
  productId: null,
  packs: true,
  badge: DEFAULT_POST_OFFER_BADGE,
};

/** A variant the shopper can pick on the thank-you offer (in stock only). */
export interface PostOfferVariant {
  id: string;
  title: string;
  image: string | null;
  /** catalog price of one piece */
  price: number;
  /** the variant's crossed-out "was" price, if any (shown when the percent is 0) */
  compareAt?: number | null;
  /** pieces on the shelf (capped), for packs bigger than the stock */
  stock: number;
}

/** A Bundle & Save pack offered on the thank-you page (priced with postOfferPackPrice). */
export type PostOfferPack = Pick<
  ProductBundleDto,
  'quantity' | 'title' | 'discountPercent' | 'price'
> &
  Partial<Pick<ProductBundleDto, 'compareAtPrice'>>;

/** The thank-you offer: the default pick plus what the shopper may change. */
export interface PostOffer extends OrderBumpOffer {
  /** percent off, from the settings (0 = no extra discount, see PostOfferSettings) */
  percent: number;
  /** the badge text, filled in (postOfferBadge); older APIs leave it out */
  badge?: string;
  /** the badge as set, `{percent}` not filled in (with percent 0 it is the pick's own saving) */
  badgeText?: string;
  /** crossed-out "was" price of one piece of a product without options (percent 0) */
  was?: number | null;
  /** pieces on the shelf of a product without options (capped) */
  stock: number;
  /** in-stock variants of a product with options (empty without options) */
  variants: PostOfferVariant[];
  /** packs of 2+ pieces (empty when packs are off or the product has none) */
  packs: PostOfferPack[];
  /** name of the product's one-piece bundle (e.g. "1 Set (5 Pcs …)") for the 1-piece choice */
  singleTitle?: string | null;
}

/** "Add to my order": the variant and the pieces chosen (default = the offer's own, 1 piece). */
export interface PostOfferChoice {
  variantId?: string | null;
  quantity?: number;
}

/** The checkout's order bump offer (picked and priced by the API from the cart's cross-sells). */
export interface OrderBumpOffer {
  productId: string;
  variantId: string | null;
  name: string;
  /** the product page's slug (storefront links the name); older APIs leave it out */
  slug?: string;
  variantTitle: string | null;
  image: string | null;
  /** catalog price */
  compareAt: number;
  /** price when added from the checkout */
  price: number;
  /** the product's first sentence, plain text (the thank-you offer shows it) */
  blurb?: string | null;
  /** order bump: the percent off set on the product (its Checkout offer discount) */
  percent?: number;
  /** order bump: the line under it set on the product; null = the store's text (bumpNote()) */
  note?: string | null;
}

/**
 * The checkout's order bump with what the shopper may pick: its in-stock variants and its Bundle
 * & Save packs (priced with postOfferPackPrice at `percent`). Older APIs sent only the offer.
 */
export type OrderBump = OrderBumpOffer &
  Partial<Pick<PostOffer, 'stock' | 'variants' | 'packs' | 'singleTitle'>>;

/**
 * Storefront checkout contracts (glowy QuickCheckout + Checkout).
 * Prices, stock and discounts are always computed by the API from the catalog; the browser
 * only says which products, variants and quantities.
 */

export type CheckoutMode = 'buy_now' | 'cart';

export interface CheckoutItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
}

export interface CheckoutLine {
  productId: string;
  variantId: string | null;
  name: string;
  /** the product page's slug (storefront links the name); older APIs leave it out */
  slug?: string;
  variantTitle: string | null;
  /** Bundle & Save offer this line is priced at (its title; null = none). Older APIs leave it out. */
  bundleTitle?: string | null;
  image: string | null;
  /** Catalog price per unit (before the bundle discount). */
  unitPrice: number;
  quantity: number;
  /** Bundle & Save tier applied to this line ("Buy 3, save 15%"), 0 when none. */
  discountPercent: number;
  /** unitPrice × quantity. */
  lineSubtotal: number;
  /** Taka taken off by the bundle tier. */
  lineDiscount: number;
  /** Units in stock right now (the checkout page warns when the quantity is above it). */
  stock?: number;
  /** Most of this product one order may hold (quantityLimit()). */
  limit?: number;
}

export interface CheckoutQuote {
  lines: CheckoutLine[];
  subtotal: number;
  /** All discounts: bundle tiers + the coupon. */
  discount: number;
  /** Taka off from Bundle & Save tiers. */
  bundleDiscount: number;
  /** The coupon applied, or null (none sent, or it doesn't apply: see couponError). */
  coupon: AppliedCoupon | null;
  /** Why the code sent doesn't apply ("This code has expired."), null otherwise. */
  couponError: string | null;
  /** Delivery is free (a bundle tier or a free-delivery coupon). */
  freeShipping: boolean;
  /** the delivery offer that lowered the delivery charge, if any */
  deliveryOffer: { id: string; name: string } | null;
  /** null until a district is chosen. */
  zone: ShippingZone | null;
  shipping: number;
  total: number;
  /** Fraud & security: the phone must be confirmed with an SMS code before ordering. */
  otpRequired: boolean;
  /** Fraud & security: this number must pay this much online first (cash on delivery refused). */
  advanceRequired: number | null;
  /** Checkout order bump (cart checkout only; null when nothing fits) */
  bump: OrderBump | null;
}

export interface CheckoutQuoteRequest {
  items: CheckoutItemInput[];
  district?: string | null;
  couponCode?: string | null;
  /** Lets the per-customer coupon limit be checked before ordering. */
  phone?: string | null;
  /** Quoted on a landing page: its offer price applies. */
  landingPageId?: string | null;
  /**
   * Checkout page: price lines above the stock too (each line carries `stock`) instead of
   * refusing the quote, so the page can point at the product. Ordering still checks stock.
   */
  stockReport?: boolean;
  /** Cart checkout: offer an order bump (`bump`); with `addBump` its line is in the totals */
  withBump?: boolean;
  addBump?: boolean;
  /** the bump's variant and pieces picked (default: the offer's variant, 1 piece) */
  bumpChoice?: PostOfferChoice | null;
}

/** Checkout "Billing address", when it differs from the delivery address. */
export interface BillingAddress {
  name: string;
  phone: string;
  /** Address with the district or city and the country (one line). */
  address: string;
  /** Optional */
  email?: string | null;
  /** Billing country; Bangladesh when missing (then the phone must be a BD mobile). */
  country?: string;
}

export interface PlaceOrderRequest {
  mode: CheckoutMode;
  items: CheckoutItemInput[];
  customerName: string;
  phone: string;
  /** Optional (checkout page). */
  email?: string | null;
  address: string;
  billing?: BillingAddress | null;
  district: string;
  note?: string | null;
  couponCode?: string | null;
  /** Placed from a landing page (/lp/<slug>): source "Landing page" + the page's id. */
  landingPageId?: string | null;
  /** 'bkash' = pay online now (Settings → Payments), else cash on delivery */
  paymentMethod?: CheckoutPaymentMethod;
  /** Send Money (bkash_manual / nagad_manual): the transaction ID from the shopper's app */
  trxId?: string | null;
  /** Cart checkout: the order bump was added (priced again by the API) */
  addBump?: boolean;
  /** the bump's variant and pieces picked (default: the offer's variant, 1 piece) */
  bumpChoice?: PostOfferChoice | null;
  /** bKash: percent paid now (50 / 75 / 100, default 100); the rest is paid on delivery */
  paymentPlan?: 50 | 75 | 100;
  /** bKash only: the storefront's callback page (its origin must be an allowed origin) */
  paymentReturnUrl?: string | null;
  /** The browser's incomplete-checkout draft, removed once this order is placed */
  sessionKey?: string | null;
  /** Fraud & security OTP: the code sent by SMS to `phone` */
  otpCode?: string | null;
  /** Pay only the advance asked from a risky number online (the rest on delivery) */
  advanceOnly?: boolean;
}

/** POST /checkout/otp: a code is on its way; ask again after `retryAfter` seconds. */
export interface CheckoutOtpSent {
  retryAfter: number;
}

/** Where the customer goes after ordering: /orders/<number>?t=<token> (valid 30 days). */
export interface PlacedOrder {
  number: string;
  token: string;
  /** bKash: send the shopper here to pay (the order waits until bKash confirms) */
  redirectUrl?: string | null;
}

/** The customer's order confirmation page. */
export interface OrderConfirmation {
  number: string;
  status: OrderStatusName;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  paymentMethod: string;
  /** online payments: pending / paid / … (null for cash on delivery) */
  paymentStatus: string | null;
  /** bKash transaction ID once paid */
  paymentReference: string | null;
  /** Taka paid in advance (bKash); the rest is collected on delivery */
  advance: number;
  note: string | null;
  couponCode: string | null;
  items: {
    /** null when the product was deleted since */
    productId: string | null;
    name: string;
    variantTitle: string | null;
    /** Bundle & Save offer the line was priced at (null = none, or an older order) */
    bundleTitle?: string | null;
    image: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    /** added from the thank-you page offer */
    postPurchase: boolean;
  }[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  /** Thank-you page: the product offered at the settings' percent off (null = none to show). */
  postOffer: PostOffer | null;
  /** The order can still take or drop the offer (pending, cash on delivery). */
  postOfferOpen: boolean;
}
