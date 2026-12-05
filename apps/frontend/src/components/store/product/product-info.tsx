'use client';

import { bundleDisplay, type CrossSellCard } from '@ehans/shared';
import { useRef, useState } from 'react';
import { formatPrice } from '@/lib/format';
import { whatsappUrl } from '@/lib/whatsapp';
import { useStoreSettings } from '../providers/store-settings';
import { addButtonProps, useAddToCart } from '../providers/use-add-to-cart';
import { LiveViewers } from './live-viewers';
import { useProduct } from './product-context';
import { productPhotoOnScreen } from '../fly-to-cart';

/** Inline styles the live cash-on-delivery app puts on its "ORDER NOW" button. */
const COD_BUTTON_STYLE: React.CSSProperties = {
  backgroundColor: 'rgb(255, 84, 84)',
  color: 'rgb(255, 255, 255)',
  fontSize: 16,
  fontWeight: 700,
  fontStyle: 'normal',
  padding: '14px 28px',
  border: 'none',
  borderRadius: 4,
  boxShadow: 'rgba(0, 0, 0, 0.125) 0px 1px 3px',
  gap: 0,
};

const CaretIcon = () => (
  <svg aria-hidden="true" focusable="false" className="icon icon-caret" viewBox="0 0 10 6">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M9.354.646a.5.5 0 00-.708 0L5 4.293 1.354.646a.5.5 0 00-.708.708l4 4a.5.5 0 00.708 0l4-4a.5.5 0 000-.708z"
      fill="black"
    ></path>
  </svg>
);

const ACCORDION = [
  {
    title: 'Returns',
    items: [
      'Not satisfied? Return it easily — no stress, no hassle',
      'Product must be unused with original box & accessories',
      'No return for misuse, water damage, or physical damage',
      'Return request within 7 days of delivery',
    ],
  },
  {
    title: 'Care Instructions',
    items: [
      'Test on a small hidden area before first use',
      'Close the lid tightly after use',
      'Store in a cool, dry place away from direct sunlight',
      'Keep out of reach of children; avoid contact with eyes',
    ],
  },
];

function Accordion({
  items = ACCORDION,
  startOpen = 0,
}: {
  items?: { title: string; items: string[] }[];
  startOpen?: number;
}) {
  const [open, setOpen] = useState(startOpen); // first item open by default (template)
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [heights, setHeights] = useState<Record<number, number>>({});
  return (
    <div className="product-description-accordion">
      <div className="product-accordion-items">
        {items.map((item, i) => (
          <div key={item.title} className={`product-accordion-item${open === i ? ' active' : ''}`}>
            <div
              className="item-title-wrapper product-accordion-toggle-btn"
              onClick={() => {
                setHeights((h) => ({ ...h, [i]: refs.current[i]?.scrollHeight ?? 0 }));
                setOpen(open === i ? -1 : i);
              }}
            >
              <h6 className="item-title">{item.title}</h6>
              <span className="icon">
                <CaretIcon />
              </span>
            </div>
            <div
              className="product-accordion-item-content"
              ref={(el) => {
                refs.current[i] = el;
              }}
              style={
                open === i ? { maxHeight: heights[i] ? `${heights[i]}px` : 'none' } : undefined
              }
            >
              <div className="product-accordion-item-content-inner">
                <ul>
                  {item.items.map((t) => (
                    <li key={t}>
                      <p>{t}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const MARQUEE = Array.from({ length: 6 });

export function ProductInfo() {
  const {
    product,
    variant,
    setVariantId,
    unit,
    bundleQty,
    setBundleQty,
    cartLine,
    buyWith,
    toggleBuyWith,
    clearBuyWith,
    extraItems,
    variantOf,
    chooseVariant,
    setBuyNowOpen,
  } = useProduct();
  const { state, add } = useAddToCart();
  const store = useStoreSettings();
  const [tab, setTab] = useState<'description' | 'specification' | 'faq'>('description');
  const btn = addButtonProps(
    state,
    unit.inStock ? 'add to cart' : 'sold out',
    'btn product-add-to-cart-btn',
  );
  const rating = product.ratingAverage ?? 0;

  // cross-sell rows show the chosen variant's price, image and stock
  const rowPrice = (p: CrossSellCard) => variantOf(p)?.price ?? p.price;
  const rowImage = (p: CrossSellCard) => variantOf(p)?.image?.url ?? p.image?.url ?? null;
  const rowInStock = (p: CrossSellCard) => variantOf(p)?.inStock ?? p.inStock;

  /** Compact variant dropdown for a cross-sell product with options (ehans-additions.css). */
  const variantSelect = (card: CrossSellCard) =>
    card.variants.length > 1 ? (
      <span className="product-variant-pick">
        <select
          aria-label={`Choose ${card.name}`}
          value={variantOf(card)?.id ?? ''}
          onChange={(e) => chooseVariant(card.id, e.target.value)}
          onClick={(e) => e.stopPropagation()}
        >
          {card.variants.map((v) => (
            <option key={v.id} value={v.id} disabled={!v.inStock}>
              {v.inStock ? v.title : `${v.title} (sold out)`}
            </option>
          ))}
        </select>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 10 6">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M9.354.646a.5.5 0 00-.708 0L5 4.293 1.354.646a.5.5 0 00-.708.708l4 4a.5.5 0 00.708 0l4-4a.5.5 0 000-.708z"
            fill="currentColor"
          />
        </svg>
      </span>
    ) : null;

  const addMain = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!unit.inStock) return;
    const photo = productPhotoOnScreen();
    add([{ item: cartLine(bundleQty), qty: bundleQty }, ...extraItems.map((item) => ({ item }))], {
      flyFrom: photo ?? e.currentTarget,
      fromImage: Boolean(photo),
    });
    clearBuyWith();
  };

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
      {product.ratingCount ? (
        <a href="#product-review" className="product-rattings">
          <span
            className="product-rattings-stars"
            style={{ '--rating': String(rating) } as React.CSSProperties}
          ></span>{' '}
          <span className="rattings-count">
            {rating.toFixed(1)} From {product.ratingCount} Reviews
          </span>
        </a>
      ) : null}
      <h1 className="product-title">{product.name}</h1>
      <div className="product-price-wrap">
        {unit.compareAtPrice && unit.compareAtPrice > unit.price ? (
          <p className="previous-price">{formatPrice(unit.compareAtPrice)}</p>
        ) : null}
        <p className="latest-price">{formatPrice(unit.price)}</p>
        {unit.compareAtPrice && unit.compareAtPrice > unit.price ? (
          <p className="product-price-save">
            - {Math.floor(((unit.compareAtPrice - unit.price) / unit.compareAtPrice) * 100)}%
          </p>
        ) : null}
      </div>
      {variant && product.variantPickerEnabled ? (
        // the product's options (e.g. Quantity: 1 Pcs / 3 Pcs), as one compact picker
        <div className="product-variant-main">
          <span className="product-variant-main-label">
            {product.options.map((o) => o.name).join(' / ')}:
          </span>{' '}
          <span className="product-variant-pick">
            <select
              aria-label={`Choose ${product.options.map((o) => o.name.toLowerCase()).join(' / ')}`}
              value={variant.id}
              onChange={(e) => setVariantId(e.target.value)}
            >
              {product.variants.map((v) => (
                <option key={v.id} value={v.id} disabled={v.stock <= 0}>
                  {v.stock > 0 ? v.title : `${v.title} (sold out)`}
                </option>
              ))}
            </select>
            <svg aria-hidden="true" focusable="false" viewBox="0 0 10 6">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M9.354.646a.5.5 0 00-.708 0L5 4.293 1.354.646a.5.5 0 00-.708.708l4 4a.5.5 0 00.708 0l4-4a.5.5 0 000-.708z"
                fill="currentColor"
              />
            </svg>
          </span>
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
        <button
          className={btn.className}
          type="button"
          aria-busy={btn['aria-busy']}
          disabled={!unit.inStock}
          onClick={addMain}
        >
          {btn.children}
        </button>{' '}
        {/* live ehansmart.com: the cash-on-delivery app's "ORDER NOW" button (its inline styles
            are the app's settings); here it opens the buy-now popup */}
        <div className="cod-btn-wrapper cod-btn-wrapper--product">
          <button
            type="button"
            className="cod-buy-btn cod-animate-shake"
            style={COD_BUTTON_STYLE}
            disabled={!unit.inStock}
            onClick={() => setBuyNowOpen(true)}
          >
            <span className="cod-buy-btn__content">
              <span style={{ width: 20, height: 20, display: 'inline-flex' }}>
                <svg
                  width="100%"
                  height="100%"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M16 10a4 4 0 0 1-8 0"></path>
                  <path d="M3.103 6.034h17.794"></path>
                  <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"></path>
                </svg>
              </span>
              <span>ORDER NOW</span>
            </span>
          </button>
        </div>
        <div className="product-contact-btn-wrap">
          <a href={`tel:${store.phone}`} className="btn product-call-btn">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6.6 3.5 9 3l2 4-2 1.5a13 13 0 0 0 6.5 6.5L17 13l4 2-.5 2.4a3 3 0 0 1-3.2 2.4C10.4 19 5 13.6 4.2 6.7A3 3 0 0 1 6.6 3.5Z"></path>
              <path d="M15.5 4.5a6 6 0 0 1 4 4"></path>
              <path d="M15.5 7.5a3 3 0 0 1 1.5 1.5"></path>
            </svg>{' '}
            call now
          </a>{' '}
          <a
            href={whatsappUrl(store, `Hi, I want to order: ${product.name}`)}
            className="btn product-whatsapp-btn"
            target="_blank"
            rel="noopener"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z"></path>
              <path d="M8.5 8.5c.3-.6.6-.6.9-.1l.7 1.2c.2.3.1.6-.1.8l-.5.5c.6 1.1 1.5 2 2.6 2.6l.5-.5c.2-.2.5-.3.8-.1l1.2.7c.5.3.5.6-.1.9"></path>
            </svg>{' '}
            whatsapp
          </a>
        </div>
      </div>

      {product.buyWith.length ? (
        <div className="product-buy-with">
          <h4 className="product-buy-with-title">{product.buyWithTitle ?? 'Buy it with'}</h4>
          {product.buyWith.map((p) => (
            <label key={p.id} className="product-buy-with-item">
              <input
                type="checkbox"
                className="product-buy-with-checkbox"
                data-id={p.id}
                checked={buyWith.has(p.id)}
                disabled={!rowInStock(p)}
                onChange={() => toggleBuyWith(p.id)}
              />
              <div className="product-buy-with-img">
                {rowImage(p) ? <img src={rowImage(p)!} alt={p.name} /> : null}
              </div>
              <span className="product-buy-with-name">
                {p.name}
                {variantSelect(p)}
              </span>{' '}
              <span className="product-buy-with-price">{formatPrice(rowPrice(p))}</span>
            </label>
          ))}
        </div>
      ) : null}

      {product.upsells.length ? (
        <div className="product-upsell">
          <h4 className="product-upsell-title-main">
            {product.upsellTitle ?? `Complete your ${product.category.name.toLowerCase()}`}
          </h4>
          {product.upsells.map((p) => (
            <div key={p.id} className="product-upsell-item" data-id={p.id}>
              <div className="product-upsell-img">
                {rowImage(p) ? <img src={rowImage(p)!} alt={p.name} /> : null}
              </div>
              <div className="product-upsell-content">
                <p className="product-upsell-title">{p.name}</p>
                {variantSelect(p)}
                <div className="product-upsell-bottom">
                  <p className="product-upsell-price">{formatPrice(rowPrice(p))}</p>
                  {/* marks it (with the chosen variant) for the main "add to cart"; click again to unmark */}
                  <button
                    className={`btn product-upsell-btn${buyWith.has(p.id) ? ' added' : ''}`}
                    type="button"
                    aria-pressed={buyWith.has(p.id)}
                    disabled={!rowInStock(p)}
                    onClick={() => toggleBuyWith(p.id)}
                  >
                    {buyWith.has(p.id) ? (
                      <>
                        added <span>✓</span>
                      </>
                    ) : (
                      <>
                        add <span>+</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="product-tab">
        <div className="product-tab-nav">
          <button
            className={`product-tab-nav-item${tab === 'description' ? ' active' : ''}`}
            type="button"
            onClick={() => setTab('description')}
          >
            Description
          </button>{' '}
          <button
            className={`product-tab-nav-item${tab === 'specification' ? ' active' : ''}`}
            type="button"
            onClick={() => setTab('specification')}
          >
            Specification
          </button>
          {product.faqs.length ? (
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
        <div
          className={`product-tab-panel${tab === 'specification' ? ' active' : ''}`}
          id="product-tab-specification"
        >
          <table className="product-spec-table">
            <tbody>
              {product.specifications.map((s) => (
                <tr key={s.label}>
                  <th>{s.label}</th>
                  <td>{s.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {product.faqs.length ? (
          <div
            className={`product-tab-panel${tab === 'faq' ? ' active' : ''}`}
            id="product-tab-faq"
          >
            <Accordion
              items={product.faqs.map((f) => ({ title: f.question, items: [f.answer] }))}
              startOpen={-1}
            />
          </div>
        ) : null}
      </div>
      <Accordion />
    </div>
  );
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
