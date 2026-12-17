'use client';

import type { CheckoutItemInput, ProductDetail } from '@ehans/shared';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { getPublicEnv } from '@/lib/env';
import { useIsClient } from '../hooks';
import { bundleLabels, cartActions, piecesOf, useCart } from '../providers/cart-store';
import { QuickCheckout } from './quick-checkout';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noSubscribe = () => () => undefined;

/**
 * Cart checkout (`/checkout`) in the landing page's checkout design: the same form as the quick
 * checkout popup (`QuickCheckout`), shown in the page, with stock warnings, × per line and an
 * optional note. Prices, the recommended product and delivery are always the API's quote.
 */
export function CheckoutView() {
  const { items, clear, remove, repair } = useCart();
  const ready = useIsClient();
  // lines saved above the product's limit (older carts) come down to it, with the pop-up
  useEffect(() => {
    if (ready) cartActions.fitLimits();
  }, [ready]);
  // placed: the cart is emptied while the confirmation page loads (not "Your cart is empty")
  const [placed, setPlaced] = useState(false);

  // back from an online gateway without paying: say why
  const paymentError = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get('payment_error')?.slice(0, 300) ?? null,
    () => null,
  );

  // carts from older versions of the shop may hold lines without usable ids
  const usable = (i: (typeof items)[number]) =>
    Boolean(i.productId && UUID.test(i.productId) && (!i.variantId || UUID.test(i.variantId)));
  const stale = items.filter((i) => !usable(i));
  const orderItems: CheckoutItemInput[] = items.filter(usable).map((i) => ({
    productId: i.productId!,
    variantId: i.variantId ?? null,
    quantity: piecesOf(i),
  }));

  // a line made from a cached page may carry demo ids: look its product up by the line's link
  // and put the database ids on it (same variant, else the variant named in the title)
  const staleKey = stale.map((i) => i.id).join('|');
  useEffect(() => {
    if (!staleKey) return;
    const controller = new AbortController();
    const base = getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/$/, '');
    for (const line of stale) {
      const slug = /^\/products\/([^/?#]+)/.exec(line.url)?.[1];
      if (!slug) continue;
      fetch(`${base}/catalog/products/${slug}`, { signal: controller.signal })
        .then((r) => (r.ok ? (r.json() as Promise<ProductDetail>) : null))
        .then((p) => {
          if (!p) return;
          const variant =
            p.variants.find((v) => v.id === line.variantId) ??
            p.variants.find((v) => line.title === `${p.name} (${v.title})`) ??
            (p.variants.length === 1 ? p.variants[0] : undefined);
          if (variant || (!line.variantId && !p.variants.length)) {
            repair(line.id, { productId: p.id, variantId: variant?.id });
          }
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per set of stale lines
  }, [staleKey]);

  if (!ready) return <div className="qx-checkout" />;

  if (!items.length && !placed) {
    return (
      <div className="dco">
        <div className="container">
          <div className="panel dco-empty">
            <strong>Your cart is empty</strong>
            <p>Add a product before checking out.</p>
            <Link className="dco-btn" href="/collections">
              Shop Now
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <QuickCheckout
      inline
      open={false}
      onClose={() => undefined}
      mode="cart"
      items={orderItems}
      lineLabels={bundleLabels(items)}
      onPlaced={() => {
        setPlaced(true);
        clear();
      }}
      initialError={paymentError}
      blocked={stale.length ? 'কার্টের একটি পণ্য আপডেট হচ্ছে — একটু অপেক্ষা করুন' : null}
      onRemoveLine={(productId, variantId) => {
        // the quote names the single "Default Title" variant of a product without options,
        // while its cart line has no variant: a line without one matches any variant
        for (const i of items) {
          if (i.productId === productId && (!i.variantId || i.variantId === variantId)) {
            remove(i.id);
          }
        }
      }}
    />
  );
}
