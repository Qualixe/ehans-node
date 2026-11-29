import { describe, expect, it } from 'vitest';
import { type CouponFacts, couponDiscount, couponState, evaluateCoupon } from './coupon-rules.js';

const coupon = (over: Partial<CouponFacts> = {}): CouponFacts => ({
  code: 'EID10',
  kind: 'percent',
  value: 10,
  minSubtotal: 0,
  maxDiscount: null,
  usageLimit: null,
  perCustomerLimit: null,
  startsAt: null,
  endsAt: null,
  isActive: true,
  ...over,
});
const now = new Date('2026-11-29T10:00:00Z');
const unused = { used: 0, usedByPhone: 0 };

describe('couponDiscount', () => {
  it('takes a rounded percentage, capped by the maximum', () => {
    expect(couponDiscount(coupon(), 1255)).toBe(126);
    expect(couponDiscount(coupon({ maxDiscount: 100 }), 1255)).toBe(100);
  });

  it('never takes more than the products cost', () => {
    expect(couponDiscount(coupon({ kind: 'fixed', value: 500 }), 300)).toBe(300);
    expect(couponDiscount(coupon({ kind: 'percent', value: 100 }), 300)).toBe(300);
  });

  it('gives no product discount for free delivery', () => {
    expect(couponDiscount(coupon({ kind: 'free_shipping', value: 0 }), 900)).toBe(0);
  });
});

describe('couponState', () => {
  it('orders disabled → expired → scheduled → used up → active', () => {
    expect(couponState(coupon({ isActive: false }), 0, now)).toBe('disabled');
    expect(couponState(coupon({ endsAt: new Date('2026-11-29T09:00:00Z') }), 0, now)).toBe(
      'expired',
    );
    expect(couponState(coupon({ startsAt: new Date('2026-12-01T00:00:00Z') }), 0, now)).toBe(
      'scheduled',
    );
    expect(couponState(coupon({ usageLimit: 5 }), 5, now)).toBe('used_up');
    expect(couponState(coupon({ usageLimit: 5 }), 4, now)).toBe('active');
  });
});

describe('evaluateCoupon', () => {
  it('applies with a label and the discount', () => {
    expect(evaluateCoupon(coupon(), 1000, unused, now)).toEqual({
      applied: {
        code: 'EID10',
        kind: 'percent',
        discount: 100,
        freeShipping: false,
        label: '10% off',
      },
    });
  });

  it('refuses below the minimum products total', () => {
    expect(evaluateCoupon(coupon({ minSubtotal: 1500 }), 1000, unused, now)).toEqual({
      error: 'Spend at least ৳1,500 on products to use this code.',
    });
  });

  it('refuses a phone that reached its limit, but not before the phone is known', () => {
    const c = coupon({ perCustomerLimit: 1 });
    expect(evaluateCoupon(c, 1000, { used: 3, usedByPhone: 1 }, now)).toEqual({
      error: "You've already used this code.",
    });
    expect(evaluateCoupon(c, 1000, { used: 3, usedByPhone: null }, now)).toHaveProperty('applied');
  });

  it('refuses a fully used code', () => {
    expect(
      evaluateCoupon(coupon({ usageLimit: 2 }), 1000, { used: 2, usedByPhone: 0 }, now),
    ).toEqual({ error: 'This code has been fully used.' });
  });

  it('marks free delivery coupons', () => {
    const result = evaluateCoupon(coupon({ kind: 'free_shipping', value: 0 }), 500, unused, now);
    expect(result).toEqual({
      applied: {
        code: 'EID10',
        kind: 'free_shipping',
        discount: 0,
        freeShipping: true,
        label: 'Free delivery',
      },
    });
  });
});
