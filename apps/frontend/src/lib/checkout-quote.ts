import type { CheckoutItemInput, CheckoutQuote, PublicPaymentOptions } from '@ehans/shared';
import { ApiError, apiFetch } from './api-client';

/**
 * Checkout data the browser reads straight from the public API (prices, payment options).
 * Not server actions on purpose: Next.js runs a page's server actions one after another, so a
 * quote sent as an action waited behind the others and the totals appeared late.
 */

export type QuoteResult = { quote: CheckoutQuote } | { error: string };

const firstMessage = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError) {
    const m = error.body?.message ?? error.message;
    const first = Array.isArray(m) ? m[0] : m;
    // nested checks come back as "items.0.…": the shopper only needs the sentence
    if (typeof first === 'string' && first) return first.replace(/^(?:[a-z]+\.(?:\d+\.)?)+/i, '');
  }
  return fallback;
};

/** Prices and totals from the API (the browser never decides prices). */
export async function quoteCheckout(
  items: CheckoutItemInput[],
  district: string | null,
  couponCode: string | null = null,
  phone: string | null = null,
  landingPageId: string | null = null,
  stockReport = false,
  /** cart checkout: ask for the order bump offer, and whether it is added */
  bump: { addBump: boolean } | null = null,
): Promise<QuoteResult> {
  try {
    const quote = await apiFetch<CheckoutQuote>('/checkout/quote', {
      method: 'POST',
      body: JSON.stringify({
        items,
        district,
        couponCode,
        phone,
        landingPageId,
        stockReport,
        ...(bump ? { withBump: true, addBump: bump.addBump } : {}),
      }),
      cache: 'no-store',
    });
    return { quote };
  } catch (error) {
    return { error: firstMessage(error, 'We could not load your order total. Please try again.') };
  }
}

/** Online payments the checkout may offer (Settings → Payments). */
export async function paymentOptions(): Promise<PublicPaymentOptions> {
  try {
    return await apiFetch<PublicPaymentOptions>('/store/payments', { cache: 'no-store' });
  } catch {
    return { bkash: false, nagad: false, sslcommerz: false, manual: { bkash: null, nagad: null } };
  }
}
