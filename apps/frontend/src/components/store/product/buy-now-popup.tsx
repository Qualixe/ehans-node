'use client';

import { MAX_BUNDLE_PIECES } from '@ehans/shared';
import { QuickCheckout } from '../checkout/quick-checkout';
import { useProduct } from './product-context';

/**
 * "Buy it now": the quick checkout popup (landing checkout design) for the product, variant and
 * bundle chosen on the product page. Totals come from the API; the order is placed there too.
 */
export function BuyNowPopup() {
  const { product, variant, unit, bundleQty, buyNowOpen, setBuyNowOpen, landingPageId } =
    useProduct();
  // the Bundle & Save card chosen on the page, shown under the product in "Your order"
  const bundle = product.bundles.find((b) => b.quantity === bundleQty);
  const bundleName = bundle ? bundle.title?.trim() || `${bundle.quantity} pcs` : null;
  // the bundle's pieces (the API checks the product's limit)
  const quantity = Math.min(bundleQty, MAX_BUNDLE_PIECES);
  return (
    <QuickCheckout
      open={buyNowOpen}
      onClose={() => setBuyNowOpen(false)}
      mode="buy_now"
      items={[{ productId: product.id, variantId: variant?.id ?? null, quantity }]}
      landingPageId={landingPageId}
      lineLabels={bundleName ? { [`${product.id}:${variant?.id ?? ''}`]: bundleName } : {}}
      fallbackImage={unit.image ?? null}
    />
  );
}
