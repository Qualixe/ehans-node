import { describe, expect, it } from 'vitest';
import { bestDeliveryOffer, type LiveDeliveryOffer } from './delivery-offers.js';

const offer = (o: Partial<LiveDeliveryOffer>): LiveDeliveryOffer => ({
  id: 'x',
  name: 'Offer',
  target: 'all',
  minSubtotal: 0,
  productIds: [],
  landingPageIds: [],
  kind: 'free',
  insideFee: 0,
  outsideFee: 0,
  zone: 'both',
  ...o,
});
const order = {
  productIds: ['p1'],
  merchandise: 1200,
  zone: 'outside_dhaka' as const,
  landingPageId: null,
  normalFee: 130,
};

describe('bestDeliveryOffer', () => {
  it('gives free delivery over an order total', () => {
    expect(bestDeliveryOffer([offer({ minSubtotal: 1000 })], order)?.fee).toBe(0);
    expect(bestDeliveryOffer([offer({ minSubtotal: 1500 })], order)).toBeNull();
  });

  it('needs an amount for whole-order offers', () => {
    expect(bestDeliveryOffer([offer({ minSubtotal: 0 })], order)).toBeNull();
  });

  it('matches products and landing pages', () => {
    expect(bestDeliveryOffer([offer({ target: 'products', productIds: ['p1'] })], order)?.fee).toBe(
      0,
    );
    expect(
      bestDeliveryOffer([offer({ target: 'products', productIds: ['p2'] })], order),
    ).toBeNull();
    expect(
      bestDeliveryOffer([offer({ target: 'landing', landingPageIds: ['lp'] })], {
        ...order,
        landingPageId: 'lp',
      })?.fee,
    ).toBe(0);
    expect(
      bestDeliveryOffer([offer({ target: 'landing', landingPageIds: ['lp'] })], order),
    ).toBeNull();
  });

  it('keeps free delivery to its zone', () => {
    expect(bestDeliveryOffer([offer({ minSubtotal: 1, zone: 'inside' })], order)).toBeNull();
    expect(bestDeliveryOffer([offer({ minSubtotal: 1, zone: 'outside' })], order)?.fee).toBe(0);
  });

  it('uses a custom charge per zone and picks the lowest', () => {
    const a = offer({ id: 'a', minSubtotal: 1, kind: 'custom', insideFee: 40, outsideFee: 90 });
    const b = offer({ id: 'b', minSubtotal: 1, kind: 'custom', insideFee: 50, outsideFee: 60 });
    expect(bestDeliveryOffer([a, b], order)).toMatchObject({ fee: 60, offer: { id: 'b' } });
    expect(
      bestDeliveryOffer([a, b], { ...order, zone: 'inside_dhaka', normalFee: 80 }),
    ).toMatchObject({
      fee: 40,
      offer: { id: 'a' },
    });
  });

  it('ignores offers that are not cheaper than normal', () => {
    expect(
      bestDeliveryOffer([offer({ minSubtotal: 1, kind: 'custom', outsideFee: 150 })], order),
    ).toBeNull();
  });
});
