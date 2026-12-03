import type { BkashCallbackResult } from '@ehans/shared';
import { NextResponse } from 'next/server';
import { ApiError, apiFetch } from '@/lib/api-client';
import { getPublicEnv } from '@/lib/env';

/**
 * Shared end of the gateway return pages: the API settles the payment with the gateway
 * server-to-server (what the gateway put on the URL never marks an order paid on its own), then
 * the shopper goes to the confirmation page or back to checkout with a message.
 */
export async function settleAndRedirect(
  method: 'nagad' | 'sslcommerz',
  label: string,
  body: object,
): Promise<NextResponse> {
  // the public site address (behind the proxy the request URL may be an internal one)
  const site = getPublicEnv().NEXT_PUBLIC_SITE_URL;
  const back = (message: string) => {
    const to = new URL('/checkout', site);
    to.searchParams.set('payment_error', message);
    return NextResponse.redirect(to, 303);
  };
  let result: BkashCallbackResult;
  try {
    result = await apiFetch<BkashCallbackResult>(`/payments/${method}/callback`, {
      method: 'POST',
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch (error) {
    return back(
      error instanceof ApiError && (error.status === 404 || error.status === 400)
        ? `We could not find that ${label} payment. Please try again.`
        : `We could not confirm the ${label} payment. If money was taken, please call us with your phone number.`,
    );
  }
  if (result.paid && result.number && result.token) {
    const to = new URL(`/orders/${result.number}`, site);
    to.searchParams.set('t', result.token);
    to.searchParams.set('paid', method);
    return NextResponse.redirect(to, 303);
  }
  return back(result.message ?? `The ${label} payment was not completed.`);
}

export const badPaymentRedirect = (label: string) => {
  const to = new URL('/checkout', getPublicEnv().NEXT_PUBLIC_SITE_URL);
  to.searchParams.set(
    'payment_error',
    `We could not find that ${label} payment. Please try again.`,
  );
  return NextResponse.redirect(to, 303);
};
