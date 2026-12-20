'use client';

import { type CheckoutItemInput, MAX_BUNDLE_PIECES } from '@ehans/shared';
import { useState } from 'react';
import { QuickCheckout } from '../checkout/quick-checkout';
import { bundlePiecesName } from '../providers/cart-store';
import { useProduct } from './product-context';

/**
 * "Buy it now": the quick checkout popup (landing checkout design) for the product, starting with
 * the variant and bundle chosen on the product page. In the popup the shopper can change the
 * pieces (− / +) and add another colour / size, so "1 × Blue + 2 × Yellow" is one order.
 * Totals come from the API; the order is placed there too.
 */
export function BuyNowPopup() {
  const { product, variant, unit, bundleQty, buyNowOpen, setBuyNowOpen, landingPageId } =
    useProduct();
  const [items, setItems] = useState<CheckoutItemInput[]>([]);

  // each time the popup opens it starts again from what is chosen on the page
  const [wasOpen, setWasOpen] = useState(false);
  if (buyNowOpen !== wasOpen) {
    setWasOpen(buyNowOpen);
    if (buyNowOpen)
      setItems([
        {
          productId: product.id,
          variantId: variant?.id ?? null,
          quantity: Math.min(bundleQty, MAX_BUNDLE_PIECES),
        },
      ]);
  }

  // the Bundle & Save card chosen on the page, shown under that line while its pieces match
  const bundle = product.bundles.find((b) => b.quantity === bundleQty);
  const bundleName = bundle ? bundlePiecesName(bundle.title, bundle.quantity) : null;
  const labels: Record<string, string> = {};
  for (const i of items)
    if (bundleName && i.variantId === (variant?.id ?? null) && i.quantity === bundleQty)
      labels[`${i.productId}:${i.variantId ?? ''}`] = bundleName;

  const same = (i: CheckoutItemInput, variantId: string | null) =>
    (i.variantId ?? null) === variantId;
  const setQuantity = (_: string, variantId: string | null, quantity: number) =>
    setItems((list) =>
      list.map((i) =>
        same(i, variantId) ? { ...i, quantity: Math.min(MAX_BUNDLE_PIECES, quantity) } : i,
      ),
    );
  const remove = (_: string, variantId: string | null) =>
    setItems((list) => (list.length > 1 ? list.filter((i) => !same(i, variantId)) : list));

  // variants not in the order yet (in stock, or the product takes pre-orders)
  const more = product.variants.filter(
    (v) => (v.stock > 0 || product.preorder) && !items.some((i) => same(i, v.id)),
  );

  return (
    <QuickCheckout
      open={buyNowOpen}
      onClose={() => setBuyNowOpen(false)}
      mode="buy_now"
      items={items}
      landingPageId={landingPageId}
      lineLabels={labels}
      fallbackImage={unit.image ?? null}
      onQuantity={setQuantity}
      onRemoveLine={items.length > 1 ? remove : undefined}
      addMore={
        product.variants.length > 1 && more.length ? (
          <label className="add-var">
            <span>+ আরেকটি রং / সাইজ যোগ করুন</span>
            <select
              value=""
              aria-label="আরেকটি রং / সাইজ যোগ করুন"
              onChange={(e) => {
                const id = e.target.value;
                if (id)
                  setItems((list) => [
                    ...list,
                    { productId: product.id, variantId: id, quantity: 1 },
                  ]);
              }}
            >
              <option value="">বেছে নিন…</option>
              {more.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    />
  );
}
