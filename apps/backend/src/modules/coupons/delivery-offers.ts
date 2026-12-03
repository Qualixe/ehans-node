import type { DeliveryOfferTarget, DeliveryOfferZone, ShippingZone } from '@ehans/shared';

/** A delivery offer that is on and not past its end (what checkout picks from). */
export interface LiveDeliveryOffer {
  id: string;
  name: string;
  target: DeliveryOfferTarget;
  minSubtotal: number;
  productIds: string[];
  landingPageIds: string[];
  kind: 'free' | 'custom';
  insideFee: number;
  outsideFee: number;
  zone: DeliveryOfferZone;
}

/**
 * The offer that gives this order the lowest delivery charge, or null when none fits or none
 * is cheaper than the normal charge. Products and order-total offers need the products total
 * (after bundle discounts) to reach minSubtotal; landing-page offers apply to orders from those
 * pages.
 */
export function bestDeliveryOffer(
  offers: LiveDeliveryOffer[],
  order: {
    productIds: string[];
    /** products total after bundle discounts */
    merchandise: number;
    zone: ShippingZone;
    landingPageId?: string | null;
    /** the normal charge for this zone */
    normalFee: number;
  },
): { offer: LiveDeliveryOffer; fee: number } | null {
  const inside = order.zone === 'inside_dhaka';
  let best: { offer: LiveDeliveryOffer; fee: number } | null = null;
  for (const o of offers) {
    const fits =
      o.target === 'all'
        ? o.minSubtotal > 0 && order.merchandise >= o.minSubtotal
        : o.target === 'products'
          ? order.productIds.some((id) => o.productIds.includes(id)) &&
            order.merchandise >= o.minSubtotal
          : !!order.landingPageId && o.landingPageIds.includes(order.landingPageId);
    if (!fits) continue;
    let fee: number;
    if (o.kind === 'free') {
      if ((o.zone === 'inside' && !inside) || (o.zone === 'outside' && inside)) continue;
      fee = 0;
    } else fee = Math.max(0, inside ? o.insideFee : o.outsideFee);
    if (fee < order.normalFee && (!best || fee < best.fee)) best = { offer: o, fee };
  }
  return best;
}
