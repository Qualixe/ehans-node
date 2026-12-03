import type { ProductDetail } from '@ehans/shared';
import type { ResolvedLine } from '../catalog/catalog-checkout.service.js';
import { applyOffer } from '../orders/checkout.service.js';
import { withOffer } from './landing.service.js';

const line = (over: Partial<ResolvedLine>): ResolvedLine => ({
  productId: 'p1',
  variantId: null,
  name: 'Magic eraser',
  variantTitle: null,
  image: null,
  unitPrice: 700,
  quantity: 3,
  discountPercent: 15,
  lineSubtotal: 2100,
  lineDiscount: 315,
  freeDelivery: true,
  ...over,
});

describe('applyOffer (checkout on a landing page)', () => {
  it('charges the offer price for the page product, without Bundle & Save', () => {
    const [main, upsell] = applyOffer(
      [line({}), line({ productId: 'p2', unitPrice: 290, quantity: 1, lineSubtotal: 290 })],
      { productId: 'p1', offerPrice: 350 },
    );
    expect(main).toMatchObject({
      unitPrice: 350,
      lineSubtotal: 1050,
      discountPercent: 0,
      lineDiscount: 0,
      freeDelivery: false,
    });
    // the upsell add-on keeps its catalog price
    expect(upsell).toMatchObject({ productId: 'p2', unitPrice: 290, lineSubtotal: 290 });
  });

  it('changes nothing without a live page or an offer price', () => {
    const lines = [line({})];
    expect(applyOffer(lines, null)).toBe(lines);
    expect(applyOffer(lines, { productId: 'p1', offerPrice: null })).toBe(lines);
  });
});

describe('withOffer (public landing page)', () => {
  const product = {
    price: 700,
    compareAtPrice: null,
    discountPercent: null,
    variants: [{ id: 'v1', price: 700, compareAtPrice: null }],
    bundles: [{ quantity: 2, title: 'Buy 2', discountPercent: 10, badge: null }],
  } as unknown as ProductDetail;

  it('shows the offer price against the regular price and hides the bundles', () => {
    const p = withOffer(product, 350, 700);
    expect(p).toMatchObject({ price: 350, compareAtPrice: 700, discountPercent: 50, bundles: [] });
    expect(p.variants[0]).toMatchObject({ price: 350, compareAtPrice: 700 });
  });

  it('leaves the product alone when the page has no prices', () => {
    expect(withOffer(product, null, null)).toBe(product);
  });
});
