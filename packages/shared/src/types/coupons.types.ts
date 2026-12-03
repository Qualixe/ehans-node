/**
 * Discount coupons (Marketing → Coupons). The shopper types a code at checkout; the API checks
 * it and prices the discount. Money is whole taka.
 */

/** percent: X% off the products (optional taka cap); fixed: X taka off; free_shipping: no delivery charge. */
export const COUPON_KINDS = ['percent', 'fixed', 'free_shipping'] as const;
export type CouponKind = (typeof COUPON_KINDS)[number];

export const COUPON_KIND_LABELS: Record<CouponKind, string> = {
  percent: 'Percentage off',
  fixed: 'Fixed amount off',
  free_shipping: 'Free delivery',
};

/** Codes are stored upper-case: letters, digits, dash and underscore, 3–30 characters. */
export const COUPON_CODE = /^[A-Z0-9_-]{3,30}$/;

export const normalizeCouponCode = (code: string): string => code.trim().toUpperCase();

/** What the admin saves. Dates are ISO strings or null (no limit). */
export interface CouponInput {
  code: string;
  description: string | null;
  kind: CouponKind;
  /** percent: 1–100; fixed: taka; free_shipping: ignored (0). */
  value: number;
  /** Products total (after bundle discounts) the order needs to reach; 0 = any. */
  minSubtotal: number;
  /** percent only: most taka the coupon takes off; null = no cap. */
  maxDiscount: number | null;
  /** Uses across all customers; null = unlimited. */
  usageLimit: number | null;
  /** Uses per phone number; null = unlimited. */
  perCustomerLimit: number | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export type CouponState = 'active' | 'scheduled' | 'expired' | 'used_up' | 'disabled';

export interface AdminCoupon extends CouponInput {
  id: string;
  /** Orders using it right now (cancelled, returned and fake orders give their use back). */
  used: number;
  /** Taka given away on those orders. */
  discountGiven: number;
  state: CouponState;
  createdAt: string;
  updatedAt: string;
}

export type CouponStateFilter = 'all' | CouponState;

/** A coupon that applies to the current checkout. */
export interface AppliedCoupon {
  code: string;
  kind: CouponKind;
  /** Taka off the products (0 for free delivery). */
  discount: number;
  freeShipping: boolean;
  /** "10% off", "৳200 off", "Free delivery" */
  label: string;
}

// ---------------------------------------------------------------- delivery offers

/** What a delivery offer applies to. */
export const DELIVERY_OFFER_TARGETS = ['products', 'landing', 'all'] as const;
export type DeliveryOfferTarget = (typeof DELIVERY_OFFER_TARGETS)[number];
export const DELIVERY_OFFER_ZONES = ['both', 'inside', 'outside'] as const;
export type DeliveryOfferZone = (typeof DELIVERY_OFFER_ZONES)[number];

/** Marketing → Discounts → Delivery offers (client's final demo pageDelivery). */
export interface DeliveryOfferInput {
  name: string;
  target: DeliveryOfferTarget;
  /** products total (after bundle discounts) the order needs; 0 = any */
  minSubtotal: number;
  productIds: string[];
  landingPageIds: string[];
  kind: 'free' | 'custom';
  /** custom charge per zone (taka) */
  insideFee: number;
  outsideFee: number;
  /** free delivery: everywhere, inside Dhaka only or outside only */
  zone: DeliveryOfferZone;
  isActive: boolean;
  /** last Dhaka day it runs (YYYY-MM-DD), null = keeps running */
  endsOn: string | null;
}

export interface DeliveryOfferDto extends DeliveryOfferInput {
  id: string;
  used: number;
  /** on, and not past its end */
  live: boolean;
  products: { id: string; name: string; image: string | null }[];
  landingPages: { id: string; title: string; slug: string }[];
}

export interface DeliveryOffersPage {
  offers: DeliveryOfferDto[];
  /** what can be picked in the editor */
  products: { id: string; name: string; price: number; image: string | null }[];
  landingPages: { id: string; title: string; slug: string; status: string }[];
  /** the normal charges (Store settings) */
  insideFee: number;
  outsideFee: number;
}
