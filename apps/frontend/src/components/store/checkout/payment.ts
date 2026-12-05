'use client';

import type { CheckoutPaymentMethod, OnlineMethod, PublicPaymentOptions } from '@ehans/shared';
import { useEffect, useState } from 'react';
import { paymentOptions } from '@/lib/checkout-quote';
import { cartActions } from '../providers/cart-store';

let cached: Promise<PublicPaymentOptions> | null = null;
const NONE: PublicPaymentOptions = {
  bkash: false,
  nagad: false,
  sslcommerz: false,
  manual: { bkash: null, nagad: null },
};

/** Which online payments checkout may offer (Settings → Payments); read once per page. */
export function usePaymentOptions(): PublicPaymentOptions {
  const [options, setOptions] = useState<PublicPaymentOptions>(NONE);
  useEffect(() => {
    cached ??= paymentOptions();
    let alive = true;
    void cached.then((o) => alive && setOptions(o));
    return () => {
      alive = false;
    };
  }, []);
  return options;
}

/** The gateway sends the shopper back here; the page asks the API to settle the payment. */
export const gatewayReturnUrl = (method: OnlineMethod) =>
  `${window.location.origin}/payments/${method}/callback`;
export const bkashReturnUrl = () => gatewayReturnUrl('bkash');

const PENDING_KEY = 'ehans-bkash-pending';

/**
 * Off to bKash: remember whether the cart should be emptied once the payment succeeds
 * (cart checkout yes, Buy now no), then leave for bKash's payment page.
 */
export function goToGateway(url: string, order: string, clearCart: boolean): void {
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({ order, clearCart }));
  } catch {
    // storage unavailable: the cart simply stays
  }
  window.location.assign(url);
}

export const goToBkash = goToGateway;

/** On the confirmation page of a paid bKash order: empty the cart it was placed from. */
export function finishBkash(order: string): void {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return;
    const pending = JSON.parse(raw) as { order?: string; clearCart?: boolean };
    if (pending.order !== order) return;
    window.sessionStorage.removeItem(PENDING_KEY);
    if (pending.clearCart) cartActions.clear();
  } catch {
    // nothing to do
  }
}

export type { CheckoutPaymentMethod };
