import { describe, expect, it } from 'vitest';
import type { ResolvedLine } from '../catalog/catalog-checkout.service.js';
import { merchandiseOf, orderNumber, totalsFor } from './checkout.service.js';

const line = (over: Partial<ResolvedLine> = {}): ResolvedLine => ({
  productId: 'p',
  variantId: null,
  name: 'Item',
  variantTitle: null,
  image: null,
  unitPrice: 350,
  quantity: 2,
  discountPercent: 10,
  lineSubtotal: 700,
  lineDiscount: 70,
  freeDelivery: false,
  ...over,
});

const FEES = { deliveryInsideDhaka: 80, deliveryOutsideDhaka: 130 };

describe('totalsFor', () => {
  it('uses the delivery charges from store settings', () => {
    const fees = { deliveryInsideDhaka: 60, deliveryOutsideDhaka: 150 };
    expect(totalsFor([line()], 'dhaka', fees)).toMatchObject({ shipping: 60, total: 690 });
    expect(totalsFor([line()], 'rangpur', fees)).toMatchObject({ shipping: 150, total: 780 });
  });

  it('charges the Dhaka fee inside Dhaka and the outside fee elsewhere', () => {
    expect(totalsFor([line()], 'dhaka', FEES)).toMatchObject({ shipping: 80, total: 710 });
    expect(totalsFor([line()], 'rangpur', FEES)).toMatchObject({
      zone: 'outside_dhaka',
      shipping: 130,
      total: 760,
    });
  });

  it('charges nothing for delivery until a district is chosen', () => {
    expect(totalsFor([line()], null, FEES)).toMatchObject({ zone: null, shipping: 0, total: 630 });
  });

  it('gives free delivery when any line has a free-delivery bundle', () => {
    const t = totalsFor([line(), line({ freeDelivery: true })], 'rangpur', FEES);
    expect(t).toMatchObject({ freeShipping: true, shipping: 0, subtotal: 1400, total: 1260 });
  });
});

describe('totalsFor with a coupon', () => {
  it('takes the coupon off after the bundle discount and reports both', () => {
    const coupon = {
      code: 'EID10',
      kind: 'percent' as const,
      discount: 63,
      freeShipping: false,
      label: '10% off',
    };
    expect(totalsFor([line()], 'dhaka', FEES, coupon)).toMatchObject({
      bundleDiscount: 70,
      discount: 133,
      shipping: 80,
      total: 647,
    });
  });

  it('drops the delivery charge for a free-delivery coupon', () => {
    const coupon = {
      code: 'FREESHIP',
      kind: 'free_shipping' as const,
      discount: 0,
      freeShipping: true,
      label: 'Free delivery',
    };
    expect(totalsFor([line()], 'rangpur', FEES, coupon)).toMatchObject({
      freeShipping: true,
      shipping: 0,
      total: 630,
    });
  });
});

describe('merchandiseOf', () => {
  it('is the products total after bundle discounts', () => {
    expect(merchandiseOf([line(), line({ lineSubtotal: 300, lineDiscount: 0 })])).toBe(930);
  });
});

describe('orderNumber', () => {
  it('is EH + Dhaka date + 5 characters', () => {
    // 20:00 UTC on 23 Nov is already 24 Nov in Dhaka (UTC+6)
    expect(orderNumber(new Date('2026-11-23T20:00:00Z'))).toMatch(/^EH261124[A-Z2-9]{5}$/);
  });
});
