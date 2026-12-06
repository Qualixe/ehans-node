'use client';

import { bundleDisplay } from '@ehans/shared';
import { useEffect, useRef, useState } from 'react';
import { formatPrice } from '@/lib/format';
import { addButtonProps, useAddToCart } from '../providers/use-add-to-cart';
import { useProduct } from './product-context';
import { productPhotoOnScreen } from '../fly-to-cart';

/**
 * The client demo's sticky bar (`.ehans-sb` in ehans-additions.css): photo, name, variant ·
 * bundle, price and Add to cart. Shows once the main buy buttons scroll above the screen, hides
 * near the footer. Adds the selected bundle (or one piece), like the main Add to cart.
 */
export function StickyAddToCart() {
  const { product, variant, unit, bundleQty, totalFor, cartLine, extraItems, clearBuyWith } =
    useProduct();
  const { state, add } = useAddToCart();
  const [visible, setVisible] = useState(false);
  const hiddenByFooter = useRef(false);

  useEffect(() => {
    const buttons = document.querySelector('.product-btn-wrap');
    const footer = document.querySelector('footer.footer');
    const pastButtons = () => {
      const r = buttons?.getBoundingClientRect();
      return Boolean(r && (r.bottom < 0 || r.top < 0));
    };
    const observers: IntersectionObserver[] = [];
    if (buttons) {
      const o = new IntersectionObserver(([entry]) => {
        if (!entry || entry.isIntersecting) return setVisible(false);
        const r = entry.boundingClientRect;
        setVisible((r.bottom < 0 || r.top < 0) && !hiddenByFooter.current);
      });
      o.observe(buttons);
      observers.push(o);
    }
    if (footer) {
      const o = new IntersectionObserver(
        ([entry]) => {
          if (!entry) return;
          if (entry.isIntersecting) {
            hiddenByFooter.current = true;
            setVisible(false);
          } else if (hiddenByFooter.current) {
            hiddenByFooter.current = false;
            if (pastButtons()) setVisible(true);
          }
        },
        { rootMargin: '0px 0px 160px 0px' },
      );
      o.observe(footer);
      observers.push(o);
    }
    return () => observers.forEach((o) => o.disconnect());
  }, []);

  const total = totalFor(bundleQty);
  const bundle = product.bundles.find((b) => b.quantity === bundleQty);
  // crossed out: the bundle's regular price, else the variant's
  const was = bundle
    ? bundleDisplay(unit.price, bundle).compareAt
    : unit.compareAtPrice
      ? unit.compareAtPrice * bundleQty
      : null;
  const btn = addButtonProps(state, 'add to cart', 'btn ehans-sb-btn');

  return (
    <div className={`ehans-sb${visible ? ' show' : ''}`} aria-hidden={!visible} inert={!visible}>
      <div className="container">
        {unit.image ? <img src={unit.image} alt="" /> : null}
        <div className="t">
          {product.name}
          <small>{[variant?.title, bundle?.title].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="pr">
          {formatPrice(total)}
          {was && was > total ? <s>{formatPrice(was)}</s> : null}
        </div>
        <button
          className={btn.className}
          type="button"
          aria-busy={btn['aria-busy']}
          disabled={!unit.inStock}
          onClick={(e) => {
            const photo = productPhotoOnScreen();
            add([cartLine(bundleQty), ...extraItems.map((item) => ({ item }))], {
              flyFrom: photo ?? e.currentTarget,
              fromImage: Boolean(photo),
            });
            clearBuyWith();
          }}
        >
          {btn.children}
        </button>
      </div>
    </div>
  );
}
