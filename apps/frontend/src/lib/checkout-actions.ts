'use server';

import type {
  IncompleteCapture,
  OrderConfirmation,
  PostOfferChoice,
  PlacedOrder,
  PlaceOrderRequest,
} from '@ehans/shared';
import { headers } from 'next/headers';
import { getCustomerToken } from './account/session';
import { ApiError, apiFetch } from './api-client';

export type PlaceResult = { order: PlacedOrder } | { errors: string[] };

const messages = (error: unknown, fallback: string): string[] => {
  if (error instanceof ApiError) {
    const m = error.body?.message ?? error.message;
    // nested checks come back as "items.0.…" / "billing.…": the shopper only needs the sentence
    return (Array.isArray(m) ? m : [m]).map((s) => s.replace(/^(?:[a-z]+\.(?:\d+\.)?)+/i, ''));
  }
  return [fallback];
};

/**
 * Places a cash-on-delivery order. The visitor's IP goes along so the API's per-visitor
 * order limit (10 a minute, like glowy) counts the shopper, not this server.
 */

export async function placeOrder(input: PlaceOrderRequest): Promise<PlaceResult> {
  const h = await headers();
  // our proxy (nginx) overwrites X-Forwarded-For with the real visitor, so it can't be faked
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');
  // signed in: the order is saved to the customer's account ("My orders")
  const customer = await getCustomerToken();
  try {
    const order = await apiFetch<PlacedOrder>('/orders', {
      method: 'POST',
      body: JSON.stringify(input),
      cache: 'no-store',
      headers: {
        ...(ip ? { 'X-Forwarded-For': ip } : {}),
        ...(customer ? { Authorization: `Bearer ${customer}` } : {}),
      },
    });
    return { order };
  } catch (error) {
    return {
      errors: messages(error, 'We could not place your order. Please try again or call us.'),
    };
  }
}

/**
 * Saves the shopper's half-filled order form (order panel "Incomplete orders"), so staff can
 * call if they don't finish. Best effort: failures are ignored.
 */
export async function captureIncomplete(input: IncompleteCapture): Promise<void> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');
  await apiFetch('/checkout/incomplete', {
    method: 'POST',
    body: JSON.stringify(input),
    cache: 'no-store',
    headers: ip ? { 'X-Forwarded-For': ip } : {},
  }).catch(() => undefined);
}

/** Fraud & security OTP: texts a code to the shopper's phone (rate-limited by the API). */
export async function sendCheckoutOtp(
  phone: string,
): Promise<{ retryAfter: number } | { error: string }> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');
  try {
    return await apiFetch<{ retryAfter: number }>('/checkout/otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
      cache: 'no-store',
      headers: ip ? { 'X-Forwarded-For': ip } : {},
    });
  } catch (error) {
    return { error: messages(error, 'We could not send the code. Please try again.')[0]! };
  }
}

/**
 * Thank-you page offer: add it to the order, take it back out, or say no. The order link's
 * token proves it is the shopper's own order; the API checks the order is still pending.
 */
export async function postOfferAction(
  number: string,
  token: string,
  action: 'add' | 'undo' | 'decline',
  /** add: the variant and pieces picked on the offer card */
  choice?: PostOfferChoice,
): Promise<{ order: OrderConfirmation } | { error: string }> {
  const base = `/orders/${encodeURIComponent(number)}/post-offer`;
  const path = action === 'decline' ? `${base}/decline` : base;
  try {
    const order = await apiFetch<OrderConfirmation>(`${path}?t=${encodeURIComponent(token)}`, {
      method: action === 'undo' ? 'DELETE' : 'POST',
      cache: 'no-store',
      ...(action === 'add' && choice ? { body: JSON.stringify(choice) } : {}),
    });
    return { order };
  } catch (error) {
    return { error: messages(error, 'Something went wrong. Please try again.')[0]! };
  }
}
