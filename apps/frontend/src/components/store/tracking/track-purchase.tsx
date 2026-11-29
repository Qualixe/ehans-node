'use client';

import { useEffect } from 'react';
import { trackPurchaseOnce } from '@/lib/tracking';

/** The order confirmation page: one Purchase per order (reloads and revisits don't repeat it). */
export function TrackPurchase({
  number,
  total,
  productIds,
  items,
}: {
  number: string;
  total: number;
  productIds: string[];
  items: number;
}) {
  const ids = productIds.join(',');
  useEffect(() => {
    trackPurchaseOnce(number, {
      value: total,
      contentIds: ids ? ids.split(',') : [],
      numItems: items,
    });
  }, [number, total, ids, items]);
  return null;
}
