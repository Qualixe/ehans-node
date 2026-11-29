import type { AppliedCoupon, CouponKind, CouponState } from '@ehans/shared';

/** The coupon fields the rules need (a `coupons` row, kind in lower case). */
export interface CouponFacts {
  code: string;
  kind: CouponKind;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
}

export interface CouponUsage {
  /** Uses held by open orders. */
  used: number;
  /** Uses held by this phone's open orders (null: phone not known yet). */
  usedByPhone: number | null;
}

const taka = (n: number) => `৳${n.toLocaleString('en-US')}`;

/** What the admin list shows for a coupon right now. */
export function couponState(c: CouponFacts, used: number, now = new Date()): CouponState {
  if (!c.isActive) return 'disabled';
  if (c.endsAt && c.endsAt <= now) return 'expired';
  if (c.startsAt && c.startsAt > now) return 'scheduled';
  if (c.usageLimit !== null && used >= c.usageLimit) return 'used_up';
  return 'active';
}

export function couponLabel(c: Pick<CouponFacts, 'kind' | 'value'>): string {
  if (c.kind === 'percent') return `${c.value}% off`;
  if (c.kind === 'fixed') return `${taka(c.value)} off`;
  return 'Free delivery';
}

/** Taka off the products total (whole taka, never more than the products cost). */
export function couponDiscount(c: CouponFacts, merchandise: number): number {
  if (merchandise <= 0) return 0;
  if (c.kind === 'percent') {
    const off = Math.round((merchandise * c.value) / 100);
    return Math.min(off, c.maxDiscount ?? off, merchandise);
  }
  if (c.kind === 'fixed') return Math.min(c.value, merchandise);
  return 0;
}

/**
 * Whether the coupon applies to an order whose products cost `merchandise` taka (after bundle
 * discounts), and what it gives. The message is shown to the shopper as is.
 */
export function evaluateCoupon(
  c: CouponFacts,
  merchandise: number,
  usage: CouponUsage,
  now = new Date(),
): { applied: AppliedCoupon } | { error: string } {
  const state = couponState(c, usage.used, now);
  if (state === 'disabled') return { error: "This code isn't valid." };
  if (state === 'expired') return { error: 'This code has expired.' };
  if (state === 'scheduled') return { error: "This code isn't active yet." };
  if (state === 'used_up') return { error: 'This code has been fully used.' };
  if (
    c.perCustomerLimit !== null &&
    usage.usedByPhone !== null &&
    usage.usedByPhone >= c.perCustomerLimit
  ) {
    return { error: "You've already used this code." };
  }
  if (merchandise < c.minSubtotal) {
    return { error: `Spend at least ${taka(c.minSubtotal)} on products to use this code.` };
  }
  return {
    applied: {
      code: c.code,
      kind: c.kind,
      discount: couponDiscount(c, merchandise),
      freeShipping: c.kind === 'free_shipping',
      label: couponLabel(c),
    },
  };
}
