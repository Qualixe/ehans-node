'use client';

import { bundleDiscount, bundleDisplay, type ProductDetail } from '@ehans/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getPublicEnv } from '@/lib/env';
import { formatPrice, productUrl } from '@/lib/format';
import { flyToCart } from './fly-to-cart';
import { cartActions, cartLineId } from './providers/cart-store';
import { useStoreUi } from './providers/store-ui';

const MAX_QTY = 99;

/**
 * Quick add popup of the client's demo ("Choose your pack" / "Choose options"): product row
 * (photo, name, price, "See full details"), option chips, the product's "Bundle & Save" offers,
 * then "Add to cart · Tk total". Products without bundles get a quantity stepper instead.
 * Cart lines match the product page's: a bundle is one pack line (pack price, the order takes its
 * pieces), single pieces are priced per piece. Styles: `.ehans-qa`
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
  // the stepper stops at the product's max per order and, unless it takes pre-orders, the stock
  const maxQty = Math.max(
    1,
    Math.min(
      MAX_QTY,
      detail?.orderLimit ?? MAX_QTY,
      selected && !detail?.preorder ? selected.stock : MAX_QTY,
    ),
  );
  const qty = Math.min(quantity, maxQty);
  const pieces = usesBundles ? bundleQty : qty;
  // same rule as the product page and checkout (whole taka)
  const total = price * pieces - (bundle ? bundleDiscount(price, pieces, bundle) : 0);
  const ready = Boolean(product && detail && (!hasOptions || selected));

  const addToCart = () => {
    if (!product || !detail || !ready || !available) return;
    const card = quickViewTrigger?.closest('.product-card');
    const cardImage = card?.querySelector('.card-img');
    const flySource = cardImage ?? quickViewTrigger;
    close();
    // fly after the popup has closed (two frames)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => flyToCart(flySource, image, { fromImage: Boolean(cardImage) })),
    );
    // same line as the product page; the card may come from a cached page, so the ids are
    // taken from the product just fetched
    const base = {
      productId: detail.id,
      variantId: selected?.id,
      title: hasOptions && selected ? `${product.name} (${selected.title})` : product.name,
      img: image,
      url: productUrl(product.slug),
      limit: detail.orderLimit,
    };
    if (bundle && pieces > 1) {
      // a bundle: one pack at the bundle's price (the checkout orders its pieces)
      cartActions.add(
        {
          ...base,
          id: cartLineId(detail.id, selected?.id, total, pieces),
          price: total,
          pack: pieces,
          packTitle: bundle.title,
        },
        1,
      );
      return;
    }
    const unitPrice = Math.round(total / pieces);
    cartActions.add(
      {
        ...base,
        id: cartLineId(detail.id, selected?.id, unitPrice),
        price: unitPrice,
        // a one-piece bundle ("1 Pcs বেল্ট") keeps its name for the cart and checkout
        ...(bundle && pieces === 1 && bundle.title?.trim() ? { packTitle: bundle.title } : {}),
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
            // laid out as the product page's options (product-info.tsx): name above the chips,
            // buttons, colour swatches or variant images
            <div className="qa-opts">
              {options.map((option, i) => (
                <div key={option.name} className={`opt-line opt-${option.display ?? 'buttons'}`}>
                  <span className="opt-name">
                    {option.name}:
                    {option.display === 'color' || option.display === 'image' ? (
                      <b className="opt-picked"> {chosen[i]}</b>
                    ) : null}
                  </span>
                  <div className="chips" role="radiogroup" aria-label={option.name}>
                    {option.values.map((value) => {
                      const values = [...chosen];
                      values[i] = value;
                      const on = chosen[i] === value;
                      const exact = findVariant(values);
                      const inStock = (exact?.stock ?? 0) > 0 || Boolean(detail?.preorder);
                      const colour =
                        option.display === 'color' ? (option.swatches?.[value] ?? null) : null;
                      const picture =
                        option.display === 'image'
                          ? (variants.find((v) => v.options[i] === value && v.imageUrl)?.imageUrl ??
                            null)
                          : null;
                      const look = colour ? ' chip-color' : picture ? ' chip-image' : '';
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          aria-label={colour || picture ? value : undefined}
                          className={`chip-opt${look}${on ? ' on' : ''}${inStock ? '' : ' out'}`}
                          title={
                            inStock
                              ? colour || picture
                                ? value
                                : undefined
                              : `${value} · Sold out`
                          }
                          onClick={() => {
                            // that combination, else the first variant with this value (as the
                            // product page)
                            const next =
                              exact ??
                              variants.find(
                                (v) =>
                                  v.options[i] === value &&
                                  (v.stock > 0 || Boolean(detail?.preorder)),
                              ) ??
                              variants.find((v) => v.options[i] === value);
                            setChosen(next ? next.options : values);
                          }}
                        >
                          {colour ? (
                            <span className="sw" style={{ background: colour }}></span>
                          ) : picture ? (
                            <img src={picture} alt="" loading="lazy" />
                          ) : (
                            value
                          )}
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
                  const { total: tot, compareAt, savePercent } = bundleDisplay(price, b);
                  const perPiece =
                    b.perPieceText ??
                    (b.quantity > 1 ? `${formatPrice(Math.round(tot / b.quantity))}/Pcs` : null);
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
                        <b>{b.title || `${b.quantity} ${b.quantity > 1 ? 'pcs' : 'pc'}`}</b>
                        {savePercent ? <span className="sv">Save {savePercent}%</span> : null}
                        {perPiece || b.freeDelivery ? (
                          <small>
                            {perPiece}
                            {perPiece && b.freeDelivery ? ' · ' : null}
                            {b.freeDelivery ? <span className="free">Free delivery</span> : null}
                          </small>
                        ) : null}
                      </span>
                      <span className="bp">
                        {compareAt ? <s>{formatPrice(compareAt)}</s> : null}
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
                  onClick={() => setQuantity(Math.max(1, qty - 1))}
                >
                  −
                </button>
                <span aria-live="polite">{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={qty >= maxQty}
                  title={qty >= maxQty ? `Up to ${maxQty} per order` : undefined}
                  onClick={() => setQuantity(Math.min(maxQty, qty + 1))}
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
