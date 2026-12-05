'use client';

import type { ProductBundleDto, ProductDetail } from '@ehans/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPublicEnv } from '@/lib/env';
import { formatPrice, productUrl } from '@/lib/format';
import { flyToCart } from './fly-to-cart';
import { cartActions } from './providers/cart-store';
import { useStoreUi } from './providers/store-ui';

const MAX_QTY = 99;

/** Same rule as the product page and checkout: the discount is rounded to whole taka. */
function bundleTotal(unitPrice: number, b: Pick<ProductBundleDto, 'quantity' | 'discountPercent'>) {
  const full = unitPrice * b.quantity;
  return full - Math.round((full * b.discountPercent) / 100);
}

/**
 * Quick add popup of the client's demo ("Choose your pack" / "Choose options"): product row
 * (photo, name, price, "See full details"), option chips, the product's "Bundle & Save" offers,
 * then "Add to cart · Tk total". Products without bundles get a quantity stepper instead.
 * Cart lines match the product page's (unit price after the bundle discount). Styles: `.ehans-qa`
 * in styles/store/ehans-additions.css.
 */
export function QuickView() {
  const { quickView: product, quickViewTrigger, closeQuickView } = useStoreUi();
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [bundleQty, setBundleQty] = useState(1);
  const [quantity, setQuantity] = useState(1);
  const [lastId, setLastId] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // a different product was opened: reset the choices
  const openId = product?.id ?? null;
  if (openId !== lastId) {
    setLastId(openId);
    setQuantity(1);
    setBundleQty(1);
    setChosen([]);
    if (detail?.id !== openId) setDetail(null);
  }

  useEffect(() => {
    if (!product) return;
    const controller = new AbortController();
    const base = getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/$/, '');
    fetch(`${base}/catalog/products/${encodeURIComponent(product.slug)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<ProductDetail>) : null))
      .then((d) => {
        if (!d) return;
        setDetail(d);
        const first = d.variants.find((v) => v.stock > 0) ?? d.variants[0];
        if (first) setChosen(first.options);
        setBundleQty(d.bundles.find((b) => b.isDefault)?.quantity ?? 1);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [product]);

  const close = useCallback(() => {
    closeQuickView();
    quickViewTrigger?.focus({ preventScroll: true });
  }, [closeQuickView, quickViewTrigger]);

  useEffect(() => {
    document.body.classList.toggle('active', Boolean(product));
    if (!product) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [product, close]);

  const variants = detail?.variants ?? [];
  const options = detail?.options ?? [];
  const hasOptions = options.length > 0 && variants.length > 1;
  // the admin can hide the picker: the preselected (first in-stock) variant is then sold
  const showPicker = hasOptions && detail?.variantPickerEnabled !== false;
  const findVariant = (values: string[]) =>
    variants.find((v) => v.options.every((value, i) => value === values[i]));
  const selected = hasOptions ? findVariant(chosen) : variants[0];
  const price = selected?.price ?? product?.price ?? 0;
  const compare = selected ? selected.compareAtPrice : (product?.compareAtPrice ?? null);
  const available = selected
    ? selected.stock > 0 || Boolean(detail?.preorder)
    : Boolean(product?.inStock);
  const image = selected?.imageUrl ?? detail?.images[0]?.url ?? product?.image?.url ?? '';

  const bundles = detail?.bundles ?? [];
  const usesBundles = bundles.length > 0;
  const bundle = bundles.find((b) => b.quantity === bundleQty);
  const pieces = usesBundles ? bundleQty : quantity;
  const discount = usesBundles ? (bundle?.discountPercent ?? 0) : 0;
  const total = bundleTotal(price, { quantity: pieces, discountPercent: discount });
  const ready = Boolean(product && detail && (!hasOptions || selected));

  const addToCart = () => {
    if (!product || !detail || !ready || !available) return;
    const unitPrice = Math.round(price * (1 - discount / 100));
    const card = quickViewTrigger?.closest('.product-card');
    const cardImage = card?.querySelector('.card-img');
    const flySource = cardImage ?? quickViewTrigger;
    close();
    // fly after the popup has closed (two frames)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => flyToCart(flySource, image, { fromImage: Boolean(cardImage) })),
    );
    // same line as the product page: one line per variant and unit price
    cartActions.add(
      {
        // the card may come from a cached page: the ids are taken from the product just fetched
        id: `${detail.id}:${selected?.id ?? ''}:${unitPrice}`,
        productId: detail.id,
        variantId: selected?.id,
        title: hasOptions && selected ? `${product.name} (${selected.title})` : product.name,
        img: image,
        price: unitPrice,
        url: productUrl(product.slug),
      },
      pieces,
    );
  };

  return (
    <div
      className={`ehans-qa${product ? ' show' : ''}${usesBundles ? '' : ' no-bundle'}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="EhansQaTitle"
      aria-hidden={!product}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="qa-box">
        <div className="qa-head">
          <h3 id="EhansQaTitle">{usesBundles ? 'Choose your pack' : 'Choose options'}</h3>
          <button
            ref={closeRef}
            type="button"
            className="qa-close"
            aria-label="Close"
            onClick={close}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="qa-body">
          <div className="qa-prod">
            {image ? (
              <img key={image} className="swap" src={image} alt={product?.name ?? ''} />
            ) : (
              <span className="qa-img-ph" />
            )}
            <div>
              <p className="qa-name">{product?.name}</p>
              <p className="qa-price">
                {compare && compare > price ? <s>{formatPrice(compare)}</s> : null}
                <b>{formatPrice(price)}</b>
                {available ? null : <span className="qa-soldout">Sold out</span>}
              </p>
              <Link
                className="qa-link"
                href={product ? productUrl(product.slug) : '/collections'}
                onClick={() => closeQuickView()}
              >
                See full details →
              </Link>
            </div>
          </div>

          {showPicker ? (
            <div className="qa-opts">
              {options.map((option, i) => (
                <div key={option.name} className="opt-line">
                  <span className="opt-name">{option.name}:</span>
                  <div className="chips" role="radiogroup" aria-label={option.name}>
                    {option.values.map((value) => {
                      const values = [...chosen];
                      values[i] = value;
                      const on = chosen[i] === value;
                      const inStock =
                        (findVariant(values)?.stock ?? 0) > 0 || Boolean(detail?.preorder);
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          className={`chip-opt${on ? ' on' : ''}${inStock ? '' : ' out'}`}
                          title={inStock ? undefined : 'Sold out'}
                          onClick={() => setChosen(values)}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {usesBundles ? (
            <>
              <div className="qa-bundle-title">Bundle &amp; Save</div>
              <div role="radiogroup" aria-label="Bundle & Save">
                {bundles.map((b) => {
                  const on = b.quantity === bundleQty;
                  const full = price * b.quantity;
                  const tot = bundleTotal(price, b);
                  return (
                    <div
                      key={b.quantity}
                      className={`qa-bundle${on ? ' on' : ''}`}
                      role="radio"
                      aria-checked={on}
                      tabIndex={0}
                      onClick={() => setBundleQty(b.quantity)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setBundleQty(b.quantity);
                        }
                      }}
                    >
                      {b.badge ? <span className="badge">{b.badge}</span> : null}
                      <span className="radio" />
                      <span className="bt">
                        <b>{b.title}</b>
                        {b.discountPercent ? (
                          <span className="sv">Save {b.discountPercent}%</span>
                        ) : null}
                        {b.quantity > 1 ? (
                          <small>
                            {formatPrice(Math.round(tot / b.quantity))}/Pcs
                            {b.freeDelivery ? (
                              <>
                                {' · '}
                                <span className="free">Free delivery</span>
                              </>
                            ) : null}
                          </small>
                        ) : null}
                      </span>
                      <span className="bp">
                        {b.quantity > 1 && b.discountPercent ? <s>{formatPrice(full)}</s> : null}
                        {formatPrice(tot)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
        <div className="qa-foot">
          <div className="buy-row">
            {usesBundles ? null : (
              <div className="qty-step">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                >
                  −
                </button>
                <span aria-live="polite">{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(MAX_QTY, q + 1))}
                >
                  +
                </button>
              </div>
            )}
            <button
              type="button"
              className="qa-add"
              disabled={!ready || !available}
              aria-busy={!detail && Boolean(product)}
              onClick={addToCart}
            >
              {!detail
                ? 'Loading…'
                : available
                  ? `Add to cart · ${formatPrice(total)}`
                  : 'Sold out'}
            </button>
          </div>
          <small>Cash on delivery · Pay when you receive it</small>
        </div>
      </div>
    </div>
  );
}
