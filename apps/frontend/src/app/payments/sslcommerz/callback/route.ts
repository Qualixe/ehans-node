import type { NextRequest } from 'next/server';
import { badPaymentRedirect, settleAndRedirect } from '@/lib/payment-return';

const LABEL = 'card / mobile banking';

/**
 * SSLCommerz posts the shopper back here (form fields tran_id, val_id, status) to
 * ?result=success|fail|cancel. The API validates the payment with SSLCommerz before the order
 * counts as paid; the posted status is never trusted on its own.
 */
async function handle(request: NextRequest, fields: URLSearchParams | FormData) {
  const get = (k: string) => {
    const v = fields.get(k);
    return typeof v === 'string' ? v : '';
  };
  const tranId = get('tran_id');
  const valId = get('val_id');
  if (!/^[A-Z0-9]{6,20}$/.test(tranId)) return badPaymentRedirect(LABEL);
  const result = request.nextUrl.searchParams.get('result') ?? '';
  return settleAndRedirect('sslcommerz', LABEL, {
    tranId,
    valId: /^[A-Za-z0-9_-]{4,80}$/.test(valId) ? valId : null,
    // our own ?result= (success / fail / cancel) says how the shopper left the payment page
    status: (result || get('status')).toLowerCase().slice(0, 20),
  });
}

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return badPaymentRedirect(LABEL);
  }
  return handle(request, form);
}

/** Some banks send the shopper back with a plain link instead of a form post. */
export async function GET(request: NextRequest) {
  return handle(request, request.nextUrl.searchParams);
}
