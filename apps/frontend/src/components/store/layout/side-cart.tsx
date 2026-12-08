'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useCart } from '../providers/cart-store';
import { useStoreUi } from '../providers/store-ui';

export const BagIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 7h12l1 14H5L6 7z" />
    <path d="M9 7a3 3 0 0 1 6 0" />
  </svg>
);

/**
 * The client's demo floating cart tab (right edge, middle of the screen): pieces in the cart,
 * the total and "View cart". Slides in once the cart has something; hidden while the cart
 * drawer is open and on the cart / checkout pages. The add-to-cart bubble lands on it
 * (fly-to-cart.ts adds `got` + a ring). Must render inside <Suspense> (usePathname).
 */
export function SideCart() {
  const { count, total } = useCart();
  const { panel, openCart } = useStoreUi();
  const pathname = usePathname();
  const ref = useRef<HTMLButtonElement>(null);
  const last = useRef(count);

  // a change of count without a landing bubble (cart drawer +/−, another tab): small bump
  useEffect(() => {
    const el = ref.current;
    if (el && last.current > 0 && count > 0 && count !== last.current && !el.dataset.flying) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    }
    last.current = count;
  }, [count]);

  const hidden =
    panel === 'cart' ||
    pathname === '/cart' ||
    pathname.startsWith('/checkout') ||
    // the thank-you page (/orders/<number>) has no store chrome
    pathname.startsWith('/orders/');
  return (
    <button
      ref={ref}
      type="button"
      className={`ehans-side-cart${count > 0 && !hidden ? ' show' : ''}`}
      data-blocked={hidden ? '1' : undefined}
      aria-label={`View cart, ${count} item${count === 1 ? '' : 's'}`}
      aria-hidden={count === 0 || hidden}
      tabIndex={count === 0 || hidden ? -1 : 0}
      onClick={(e) => {
        e.stopPropagation();
        openCart();
      }}
      onAnimationEnd={(e) => e.currentTarget.classList.remove('bump')}
    >
      <span className="sc-top">
        <span className="sc-ic">
          <BagIcon />
        </span>
        <span>
          {count} item{count === 1 ? '' : 's'}
        </span>
      </span>
      <span className="sc-total">Tk {Math.round(total).toLocaleString('en-US')}</span>
      <span className="sc-cta">View cart</span>
    </button>
  );
}
