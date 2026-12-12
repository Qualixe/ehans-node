'use client';

import {
  bundleDisplay,
  defaultProductFaqs,
  fillStorePlaceholders,
  type PublicFaq,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatPrice } from '@/lib/format';
import { whatsappUrl } from '@/lib/whatsapp';
import { BagIcon } from '../layout/side-cart';
import { piecesOf, useCart } from '../providers/cart-store';
import { useStoreSettings } from '../providers/store-settings';
import { useStoreUi } from '../providers/store-ui';
import { addButtonProps, useAddToCart } from '../providers/use-add-to-cart';
import { LiveViewers } from './live-viewers';
import { ProductVideoCards } from './product-video-cards';
import { useProduct } from './product-context';
import { productPhotoOnScreen } from '../fly-to-cart';

/** The client demo's FAQ tab (`.fq` questions, the first one open). */
function FaqList({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="ehans-fq">
      {items.map((f, k) => (
        <details key={f.question} className="fq" open={k === 0}>
          <summary>
            {f.question}
            <span className="fq-ic" aria-hidden="true"></span>
          </summary>
          <p>{f.answer}</p>
        </details>
      ))}
    </div>
  );
}

const MARQUEE = Array.from({ length: 6 });

/**
 * `storeFaqs`: Content → FAQs. The FAQ tab shows the product's own questions when its FAQ is
 * "Custom", else the Products topic of Content → FAQs (defaultProductFaqs()).
 */
export function ProductInfo({ storeFaqs = [] }: { storeFaqs?: PublicFaq[] }) {
  const {
    product,
    variant,
    setVariantId,
    unit,
    bundleQty,
    setBundleQty,
    cartLine,
    setBuyNowOpen,
    landingPageId,
  } = useProduct();
  const router = useRouter();
  const { state, add } = useAddToCart();
  const store = useStoreSettings();
  const { items } = useCart();
  const { openCart } = useStoreUi();
  // pieces of this product in the cart (any colour / size): "Order now" orders the cart
  const pieces = items.reduce((n, i) => (i.productId === product.id ? n + piecesOf(i) : n), 0);
  // "View cart" only while the chosen colour / size is already in the cart (after the
  // "Added ✓" flash); pick another one and "Add to cart" comes back, so 1 × Blue + 2 × Yellow
  // can go in the same order
  const chosenInCart = items.some(
    (i) => i.productId === product.id && (i.variantId ?? '') === (variant?.id ?? ''),
  );
  const showViewCart = chosenInCart && state !== 'added';
  const [tab, setTab] = useState<'description' | 'faq'>('description');
  // product form → FAQ: "Custom" = its own questions, "Default" = Content → FAQs (Products)
  const custom = product.faqSource === 'custom';
  const faqs = custom
    ? product.faqs
    : defaultProductFaqs(storeFaqs).map((f) => ({
        question: f.question,
        answer: fillStorePlaceholders(f.answer, store),
      }));
  const btn = addButtonProps(
    state,
    unit.inStock ? 'add to cart' : 'sold out',
    'btn product-add-to-cart-btn',
  );

  const addMain = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!unit.inStock) return;
    const photo = productPhotoOnScreen();
    add([cartLine(bundleQty)], {
      flyFrom: photo ?? e.currentTarget,
      fromImage: Boolean(photo),
    });
  };

  // Store settings → Buy it now: the quick checkout popup, or the cart + checkout page
  // (landing pages always use the popup: their orders are tagged with the page)
  const buyNow = () => {
    if (!unit.inStock) return;
    // already in the cart: "Order now" orders the whole cart (every colour / size added)
    if (pieces && !landingPageId) return router.push('/checkout');
    if (store.quickBuy || landingPageId) return setBuyNowOpen(true);
    add([cartLine(bundleQty)]);
    router.push('/checkout');
  };

  // the price follows the chosen Bundle & Save card (its total, like the cards and sticky bar)
  const chosenBundle = product.bundles.find((b) => b.quantity === bundleQty) ?? null;
  const bundleShown = chosenBundle ? bundleDisplay(unit.price, chosenBundle) : null;
  const unitWas =
    unit.compareAtPrice && unit.compareAtPrice > unit.price ? unit.compareAtPrice : null;
  const shownPrice = bundleShown ? bundleShown.total : unit.price;
  const shownWas = bundleShown ? bundleShown.compareAt : unitWas;
  const shownSave = bundleShown
    ? bundleShown.savePercent
    : unitWas
      ? Math.floor(((unitWas - unit.price) / unitWas) * 100)
      : 0;

  return (
    <div className="product-content-area">
      <div className="product-offer-marquee">
        <div className="product-offer-marquee-track">
          {MARQUEE.map((_, i) => (
            <span key={i}>
              This Offer is <strong>For Limited Time</strong> <em>Only</em>
            </span>
          ))}
        </div>
      </div>
      <LiveViewers seed={product.soldCount + product.name.length} />
      <h1 className="product-title">{product.name}</h1>
      <div className="product-price-wrap">
        {shownWas ? <p className="previous-price">{formatPrice(shownWas)}</p> : null}
        <p className="latest-price">{formatPrice(shownPrice)}</p>
        {shownSave ? <p className="product-price-save">Save {shownSave}%</p> : null}
      </div>
      {variant && product.variantPickerEnabled ? (
        // client demo: one row per option (ehans-additions.css .ehans-pdp-opts), shown as
        // buttons, colour swatches or variant images (product form "Show on the product page as")
        <div className="ehans-pdp-opts">
          {product.options.map((option, i) => (
            <div key={option.name} className={`opt-line opt-${option.display ?? 'buttons'}`}>
              <span className="opt-name">
                {option.name}:
                {option.display === 'color' || option.display === 'image' ? (
                  <b className="opt-picked"> {variant.options[i]}</b>
                ) : null}
              </span>
              <div className="chips" role="radiogroup" aria-label={option.name}>
                {option.values.map((value) => {
                  const on = variant.options[i] === value;
                  const values = [...variant.options];
                  values[i] = value;
                  const exact = product.variants.find((v) =>
                    v.options.every((x, k) => x === values[k]),
                  );
                  const inStock = (exact?.stock ?? 0) > 0 || product.preorder;
                  const colour =
                    option.display === 'color' ? (option.swatches?.[value] ?? null) : null;
                  const image =
                    option.display === 'image'
                      ? (product.variants.find((v) => v.options[i] === value && v.imageUrl)
                          ?.imageUrl ?? null)
                      : null;
                  const look = colour ? ' chip-color' : image ? ' chip-image' : '';
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={colour || image ? value : undefined}
                      className={`chip-opt${look}${on ? ' on' : ''}${inStock ? '' : ' out'}`}
                      title={
                        inStock ? (colour || image ? value : undefined) : `${value} · Sold out`
                      }
                      onClick={() => {
                        // that combination, else the first variant with this value
                        const next =
                          exact ??
                          product.variants.find(
                            (v) => v.options[i] === value && (v.stock > 0 || product.preorder),
                          ) ??
                          product.variants.find((v) => v.options[i] === value);
                        if (next) setVariantId(next.id);
                      }}
                    >
                      {colour ? (
                        <span className="sw" style={{ background: colour }}></span>
                      ) : image ? (
                        <img src={image} alt="" loading="lazy" />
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

      {product.bundles.length ? (
        // the admin demo's "Customer sees" bundle cards (.ehans-bundles in ehans-additions.css)
        <div className="ehans-bundles">
          <div className="bh">
            <span>Bundle &amp; Save</span>
          </div>
          <div className="bp-list" role="radiogroup" aria-label="Bundle & Save">
            {product.bundles.map((b) => {
              const on = bundleQty === b.quantity;
              const { total, compareAt, savePercent } = bundleDisplay(unit.price, b);
              // older bundles had no per-piece text: show the price of one piece
              const perPiece =
                b.perPieceText ??
                (b.price === null && b.quantity > 1
                  ? `${formatPrice(Math.round(total / b.quantity))}/Pcs`
                  : null);
              return (
                <div
                  key={b.quantity}
                  className={`bp${on ? ' on' : ''}`}
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  data-quantity={b.quantity}
                  onClick={() => setBundleQty(b.quantity)}
                  onKeyDown={(e) => {
                    const i = product.bundles.indexOf(b);
                    const step =
                      e.key === 'ArrowDown' || e.key === 'ArrowRight'
                        ? 1
                        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
                          ? -1
                          : 0;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setBundleQty(b.quantity);
                    } else if (step) {
                      e.preventDefault();
                      const next =
                        product.bundles[
                          (i + step + product.bundles.length) % product.bundles.length
                        ]!;
                      setBundleQty(next.quantity);
                      const list = e.currentTarget.parentElement;
                      list
                        ?.querySelector<HTMLElement>(`[data-quantity="${next.quantity}"]`)
                        ?.focus();
                    }
                  }}
                >
                  {b.badge ? <span className="bp-badge">{b.badge}</span> : null}
                  <span className="bp-r" />
                  <div className="bp-l">
                    <div>
                      <b>{b.title || `${b.quantity} ${b.quantity > 1 ? 'pcs' : 'pc'}`}</b>
                      {savePercent ? <span className="bp-save">Save {savePercent}%</span> : null}
                    </div>
                    {perPiece || b.freeDelivery ? (
                      <small>
                        {perPiece}
                        {perPiece && b.freeDelivery ? ' · ' : null}
                        {b.freeDelivery ? <span className="free">Free delivery</span> : null}
                      </small>
                    ) : null}
                  </div>
                  <div className="bp-p">
                    {compareAt ? <s>{formatPrice(compareAt)}</s> : null}
                    <b>{formatPrice(total)}</b>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="product-btn-wrap">
        {showViewCart ? (
          <button
            className="btn product-view-cart-btn"
            type="button"
            aria-label={`View cart, ${pieces} in the cart`}
            onClick={openCart}
          >
            <BagIcon />
            view cart
            {/* keyed by the count so the number bumps when it changes */}
            <span key={pieces} className="n">
              {pieces}
            </span>
          </button>
        ) : (
          <button
            className={btn.className}
            type="button"
            aria-busy={btn['aria-busy']}
            disabled={!unit.inStock}
            onClick={addMain}
          >
            {btn.children}
          </button>
        )}{' '}
        {/* theme "buy it now" (shakes now and then, like ehans.qualixe.com); Store settings decide
            whether it shows and whether it opens the Buy now popup or the checkout page */}
        {store.buyNowButton ? (
          <button
            type="button"
            className="btn product-buy-now-btn cod-animate-shake"
            disabled={!unit.inStock}
            onClick={buyNow}
          >
            {pieces ? (
              <>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M13 2 3 14h8l-1 8 10-12h-8l1-8z" />
                </svg>
                order now
              </>
            ) : (
              'buy it now'
            )}
          </button>
        ) : null}
        <div className="product-contact-btn-wrap">
          <a href={`tel:${store.phone}`} className="btn product-call-btn">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"></path>
            </svg>{' '}
            call now
          </a>{' '}
          <a
            href={whatsappUrl(store, `Hi, I want to order: ${product.name}`)}
            className="btn product-whatsapp-btn"
            target="_blank"
            rel="noopener"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"></path>
            </svg>{' '}
            whatsapp
          </a>
        </div>
      </div>

      <div className="product-tab">
        {/* client demo: Description | FAQ (no Specification tab) */}
        <div className="product-tab-nav">
          <button
            className={`product-tab-nav-item${tab === 'description' ? ' active' : ''}`}
            type="button"
            onClick={() => setTab('description')}
          >
            Description
          </button>
          {faqs.length ? (
            <>
              {' '}
              <button
                className={`product-tab-nav-item${tab === 'faq' ? ' active' : ''}`}
                type="button"
                onClick={() => setTab('faq')}
              >
                FAQ
              </button>
            </>
          ) : null}
        </div>
        <div
          className={`product-tab-panel${tab === 'description' ? ' active' : ''}`}
          id="product-tab-description"
          // descriptionHtml is authored by staff in the admin (trusted content)
          dangerouslySetInnerHTML={{
            __html:
              product.descriptionHtml ??
              `<p>${escapeHtml(product.shortDescription ?? product.name)}</p>`,
          }}
        />
        {faqs.length ? (
          <div
            className={`product-tab-panel${tab === 'faq' ? ' active' : ''}`}
            id="product-tab-faq"
          >
            <FaqList items={faqs} />
            {custom ? null : (
              <p>
                <Link href="/faq">More questions →</Link>
              </p>
            )}
          </div>
        ) : null}
        {product.videos.length ? <ProductVideoCards /> : null}
      </div>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
