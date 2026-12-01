import type { NextRequest } from 'next/server';
import { badPaymentRedirect, settleAndRedirect } from '@/lib/payment-return';

/**
 * Nagad sends the shopper back here (?payment_ref_id=…&status=Success|Aborted|Failed). The API
 * verifies the payment with Nagad before the order counts as paid.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const paymentRefId = q.get('payment_ref_id') ?? '';
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(paymentRefId)) return badPaymentRedirect('Nagad');
  return settleAndRedirect('nagad', 'Nagad', {
    paymentRefId,
    status: (q.get('status') ?? '').slice(0, 20),
  });
}
