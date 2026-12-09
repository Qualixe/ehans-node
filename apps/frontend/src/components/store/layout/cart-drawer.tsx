'use client';

import type { CheckoutItemInput } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatPrice } from '@/lib/format';
import { QuickCheckout } from '../checkout/quick-checkout';
import { bundleLabels, cartActions, packLabel, piecesOf, useCart } from '../providers/cart-store';
import { useStoreSettings } from '../providers/store-settings';
import { useStoreUi } from '../providers/store-ui';
import { CloseIcon } from '../icons';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "Name (Variant)" lines from the quick add / product page → title + the demo's grey meta line. */
function splitTitle(title: string): { name: string; meta: string } {
  const t = title.trim();
  if (!t.endsWith(')')) return { name: t, meta: '' };
  // the "(" that matches the last ")": variants like "1 Pack (10 Pcs)" have their own brackets
  let depth = 0;
  for (let i = t.length - 1; i >= 0; i--) {
    if (t[i] === ')') depth++;
    else if (t[i] === '(' && --depth === 0) {
      const name = t.slice(0, i).trim();
      return name ? { name, meta: t.slice(i + 1, -1).trim() } : { name: t, meta: '' };
    }
  }
  return { name: t, meta: '' };
}

/**
 * The client demo's cart drawer (.cart-drawer > .cd-head / .cd-body / .cd-foot): lines with
 * image, title, variant, line price, − qty + and "Remove"; total, Checkout, secure note.
 * The theme's .cart-drawer / .cart-drawer-inner keep the slide-in and the backdrop.
 */
export function CartDrawer() {
  const { panel, closePanel } = useStoreUi();
  const router = useRouter();
  const { items, count, total, setQty, remove, clear } = useCart();
  const store = useStoreSettings();
  const open = panel === 'cart';
  // lines saved above the product's limit (older carts) come down to it, with the pop-up
  useEffect(() => {
    if (open) cartActions.fitLimits();
  }, [open]);
  // Store settings → Quick checkout: Checkout opens the quick checkout popup for the whole cart
  const [quickOpen, setQuickOpen] = useState(false);
  const orderItems: CheckoutItemInput[] = items.map((i) => ({
    productId: i.productId ?? '',
    variantId: i.variantId ?? null,
    quantity: piecesOf(i),
  }));
  // lines from older carts without usable ids are repaired on the checkout page
  const quickReady = store.quickBuy && items.every((i) => i.productId && UUID.test(i.productId));

  return (
    <>
      <div className={`cart-drawer ehans-cd${open ? ' active' : ''}`}>
        <span className="cart-drawer-close-window-btn" onClick={closePanel}></span>
        <div
          className={`cart-drawer-inner${open ? ' active' : ''}`}
          role="dialog"
          aria-label="Cart"
          aria-hidden={!open}
        >
          <div className="cd-head">
            <h3>
              Cart{' '}
              <span>
                ({count} item{count === 1 ? '' : 's'})
              </span>
            </h3>
            <button type="button" className="cd-close" aria-label="Close cart" onClick={closePanel}>
              <CloseIcon />
            </button>
          </div>
          <div className="cd-body">
            {items.length ? (
              items.map((item) => {
                const split = splitTitle(item.title);
                const name = split.name;
                const meta = [split.meta, packLabel(item)].filter(Boolean).join(' · ');
                return (
                  <div key={item.id} className="cd-item">
                    <Link href={item.url} onClick={closePanel}>
                      {item.img ? <img src={item.img} alt="" /> : <span className="cd-noimg" />}
                    </Link>
                    <div>
                      <Link className="t" href={item.url} onClick={closePanel}>
                        {name}
                      </Link>
                      {meta ? <div className="meta">{meta}</div> : null}
                      <div className="p">{formatPrice(item.price * item.qty)}</div>
                      <div className="qty">
                        <button
                          type="button"
                          aria-label="Decrease"
                          onClick={() => setQty(item.id, item.qty - 1)}
                        >
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          aria-label="Increase"
                          onClick={() => setQty(item.id, item.qty + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <button type="button" className="rm" onClick={() => remove(item.id)}>
                      Remove
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="cd-empty">
                <strong>Your Cart Is Empty</strong>
                <Link href="/collections" className="cd-btn" onClick={closePanel}>
                  Shop Now
                </Link>
              </div>
            )}
          </div>
          {items.length ? (
            <div className="cd-foot">
              <div className="cd-total">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>
              <button
                type="button"
                className="cd-btn cd-checkout"
                onClick={() => {
                  closePanel();
                  if (quickReady) setQuickOpen(true);
                  else router.push('/checkout');
                }}
              >
                Checkout
              </button>
              <small>🔒 Secure checkout · Cash on Delivery</small>
            </div>
          ) : null}
        </div>
      </div>
      {store.quickBuy ? (
        <QuickCheckout
          open={quickOpen}
          onClose={() => setQuickOpen(false)}
          mode="cart"
          items={orderItems}
          lineLabels={bundleLabels(items)}
          onPlaced={clear}
        />
      ) : null}
    </>
  );
}
