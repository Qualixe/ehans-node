'use client';

import type { ProductCard as ProductCardData } from '@ehans/shared';
import Link from 'next/link';
import { formatPrice, productUrl } from '@/lib/format';
import { addButtonProps, useAddToCart } from './providers/use-add-to-cart';
import { useStoreUi } from './providers/store-ui';
import { piecesOf, useCart } from './providers/cart-store';
import { RevealMedia } from './reveal-media';
import { BagIcon } from './layout/side-cart';

export function toCartItem(p: ProductCardData) {
  return {
    id: p.id,
    productId: p.id,
    title: p.name,
    img: p.image?.url ?? '',
    price: p.price,
    url: productUrl(p.slug),
  };
}

/** Live ehansmart.com product card. Products with options or Bundle & Save offers open quick view. */
export function ProductCard({ product }: { product: ProductCardData }) {
  const { state, add } = useAddToCart();
  const { openQuickView, openCart } = useStoreUi();
  const { items } = useCart();
  const href = productUrl(product.slug);
  const btn = addButtonProps(state, product.inStock ? 'Add to cart' : 'Sold out', 'btn');
  // once the product is in the cart the card offers "View cart" (after the "Added ✓" flash)
  const pieces = items.reduce((n, i) => (i.productId === product.id ? n + piecesOf(i) : n), 0);
  const showViewCart = pieces > 0 && state !== 'added';
  // shown price: the first bundle / variant when the API sends one (display only; adding to
  // cart still uses `price`, and products with bundles or options open quick view anyway)
  const hasCardPrice = typeof product.cardPrice === 'number';
  const shownPrice = hasCardPrice ? product.cardPrice! : product.price;
  const shownWas = hasCardPrice ? (product.cardCompareAtPrice ?? null) : product.compareAtPrice;
  const shownOff = hasCardPrice
    ? shownWas && shownWas > shownPrice
      ? Math.floor(((shownWas - shownPrice) / shownWas) * 100)
      : null
    : product.discountPercent;

  return (
    <div className="product-card">
      <div className="card-image-wrap">
        {shownOff ? <span className="card-badge">-{shownOff}%</span> : null}
        <RevealMedia
          className="card-img"
          src={product.image?.url ?? null}
          width={520}
          height={520}
          imgClassName="card_img"
        >
          {(img) => (
            <Link className="main-img" href={href} tabIndex={-1} aria-hidden="true">
              {img}
            </Link>
          )}
        </RevealMedia>
      </div>
      <div className="card-content">
        <div className="card-title-wrap">
          <Link href={href} className="card-title">
            {product.name}
          </Link>
        </div>
        <div className="card-price-wrap">
          {shownWas && shownWas > shownPrice ? (
            <p className="previous-price">
              <span className="visually-hidden">Regular price</span> <s>{formatPrice(shownWas)}</s>
            </p>
          ) : null}
          <p className="latest-price">
            <span className="visually-hidden">Sale price</span>
            {formatPrice(shownPrice)}
          </p>
        </div>
        {/* live ehansmart.com card buttons: add (or options → quick view), then "View cart" */}
        <div className="card-btn">
          <div className="card-btn-add" hidden={showViewCart}>
            {product.hasVariants || product.hasBundles ? (
              <a
                href={href}
                className="btn card-btn-options quick-view-open"
                aria-haspopup="dialog"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (product.inStock) openQuickView(product, e.currentTarget);
                }}
              >
                {product.inStock ? 'Add to cart' : 'Sold out'}
              </a>
            ) : (
              // live markup: .card-btn-add > form.card-form > button[data-card-add]
              // (the live card.css hides anything else inside .card-btn-add)
              <form
                className="card-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const cardImage = e.currentTarget
                    .closest('.product-card')
                    ?.querySelector('.card-img');
                  add([{ item: toCartItem(product) }], {
                    flyFrom: cardImage ?? e.currentTarget,
                    fromImage: Boolean(cardImage),
                  });
                }}
              >
                <button
                  type="submit"
                  className={btn.className}
                  data-card-add=""
                  aria-busy={btn['aria-busy']}
                  disabled={!product.inStock}
                >
                  {btn.children}
                </button>
              </form>
            )}
          </div>
          <a
            href="/cart"
            className="btn card-btn-view"
            aria-label={`View cart, ${pieces} in the cart`}
            hidden={!showViewCart}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openCart();
            }}
          >
            <BagIcon />
            View cart
            {/* keyed by the count so the number bumps when it changes */}
            <span key={pieces} className="n">
              {pieces}
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
