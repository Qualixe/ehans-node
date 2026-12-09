'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flyToCart } from '../fly-to-cart';
import { trackEvent } from '@/lib/tracking';
import { type CartItem, cartActions } from './cart-store';

export type AddState = 'idle' | 'loading' | 'added';

interface AddOptions {
  /** Element the product image flies from (card image or the clicked button). */
  flyFrom?: Element | null;
  /** True when flyFrom is the product image (flyer starts at the image's size). */
  fromImage?: boolean;
}

/**
 * Live ehansmart.com add-to-cart feedback: the product image flies into the header
 * cart icon (which bumps), the button turns green "Added ✓" for 1.8s. The cart
 * drawer is not opened — the cart bubble count updates instead.
 */
export function useAddToCart() {
  const [state, setState] = useState<AddState>('idle');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const add = useCallback(
    (lines: { item: Omit<CartItem, 'qty'>; qty?: number }[], options: AddOptions = {}) => {
      if (state === 'loading' || !lines.length) return;
      // the cart stops at the product's limit (and shows why): nothing added = no "Added ✓"
      const added = lines.reduce((n, { item, qty }) => n + cartActions.add(item, qty ?? 1), 0);
      if (!added) return;
      flyToCart(options.flyFrom, lines[0]!.item.img, { fromImage: options.fromImage });
      trackEvent('AddToCart', {
        value: lines.reduce((n, { item, qty }) => n + item.price * (qty ?? 1), 0),
        contentIds: lines.map(({ item }) => item.productId ?? item.id),
        contentName: lines[0]!.item.title,
        numItems: lines.reduce((n, { qty }) => n + (qty ?? 1), 0),
      });
      setState('added');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setState('idle'), 1800);
    },
    [state],
  );

  return { state, add };
}

/** Classes + label the theme applies to an add-to-cart button. */
export function addButtonProps(state: AddState, label: string, baseClass: string) {
  return {
    className: [baseClass, state === 'loading' ? 'loading' : '', state === 'added' ? 'added' : '']
      .filter(Boolean)
      .join(' '),
    children: state === 'added' ? 'Added ✓' : label,
    'aria-busy': state === 'loading',
  };
}
