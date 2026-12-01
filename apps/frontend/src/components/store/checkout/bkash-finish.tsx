'use client';

import { useEffect } from 'react';
import { finishBkash } from './payment';

/** Empties the cart after a successful bKash payment for this order (cart checkout only). */
export function BkashFinish({ order }: { order: string }) {
  useEffect(() => finishBkash(order), [order]);
  return null;
}
