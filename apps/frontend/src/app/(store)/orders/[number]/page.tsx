import type { OrderConfirmation } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { ApiError, apiFetch } from '@/lib/api-client';
import { ThankYouView } from '@/components/store/checkout/thank-you-view';
import { TrackPurchase } from '@/components/store/tracking/track-purchase';
import { BkashFinish } from '@/components/store/checkout/bkash-finish';
import { ThankYouSkeleton } from '@/components/store/loading/skeletons';

export const metadata: Metadata = { title: 'Thank you', robots: { index: false } };

async function Confirmation({
  params,
  searchParams,
}: Pick<PageProps<'/orders/[number]'>, 'params' | 'searchParams'>) {
  const [{ number }, query] = await Promise.all([params, searchParams]);
  await connection();
  const token = typeof query.t === 'string' ? query.t : '';
  if (!/^EH\d{6}[A-Z0-9]{5}$/.test(number) || !token) notFound();

  let order: OrderConfirmation;
  try {
    order = await apiFetch<OrderConfirmation>(`/orders/${number}?t=${encodeURIComponent(token)}`, {
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }

  return (
    // the client's storefront demo thank-you page (offer, confetti) around the order
    <ThankYouView order={order} token={token}>
      {order.paymentStatus === 'paid' ? <BkashFinish order={order.number} /> : null}
      <TrackPurchase
        number={order.number}
        total={order.total}
        productIds={order.items.map((i) => i.productId).filter((id): id is string => id !== null)}
        items={order.items.reduce((n, i) => n + i.quantity, 0)}
      />
    </ThankYouView>
  );
}

export default function OrderPage({ params, searchParams }: PageProps<'/orders/[number]'>) {
  return (
    <Suspense fallback={<ThankYouSkeleton />}>
      <Confirmation params={params} searchParams={searchParams} />
    </Suspense>
  );
}
