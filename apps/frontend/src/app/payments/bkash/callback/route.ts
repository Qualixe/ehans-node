import type { BkashCallbackResult } from '@ehans/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { ApiError, apiFetch } from '@/lib/api-client';
import { getPublicEnv } from '@/lib/env';

/**
 * bKash sends the shopper back here (?paymentID=…&status=success|failure|cancel). The API settles
 * the payment with bKash server-to-server; the query string alone never marks an order paid.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  // the public site address (behind the proxy the request URL may be an internal one)
  const site = getPublicEnv().NEXT_PUBLIC_SITE_URL;
  const paymentID = url.searchParams.get('paymentID') ?? '';
  const status = url.searchParams.get('status') ?? '';
  const back = (message: string) => {
    const to = new URL('/checkout', site);
    to.searchParams.set('payment_error', message);
    return NextResponse.redirect(to, 303);
  };
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(paymentID)) {
    return back('We could not find that bKash payment. Please try again.');
  }
  let result: BkashCallbackResult;
  try {
    result = await apiFetch<BkashCallbackResult>('/payments/bkash/callback', {
      method: 'POST',
      body: JSON.stringify({ paymentID, status: status.slice(0, 20) }),
      cache: 'no-store',
    });
  } catch (error) {
    const message =
      error instanceof ApiError && error.status === 404
        ? 'We could not find that bKash payment. Please try again.'
        : 'We could not confirm the bKash payment. If money was taken, please call us with your phone number.';
    return back(message);
  }
  if (result.paid && result.number && result.token) {
    const to = new URL(`/orders/${result.number}`, site);
    to.searchParams.set('t', result.token);
    to.searchParams.set('paid', 'bkash');
    return NextResponse.redirect(to, 303);
  }
  return back(result.message ?? 'The bKash payment was not completed.');
}
