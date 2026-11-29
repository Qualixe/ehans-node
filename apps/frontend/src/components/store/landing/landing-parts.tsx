'use client';

import { formatTaka } from '@/lib/format';
import { whatsappUrl } from '@/lib/whatsapp';
import { useProduct } from '../product/product-context';
import { useStoreSettings } from '../providers/store-settings';

/** Price line: today's price, the crossed-out compare-at price and the saving. */
function Price() {
  const { unit } = useProduct();
  const was = unit.compareAtPrice && unit.compareAtPrice > unit.price ? unit.compareAtPrice : null;
  return (
    <div className="lp-price">
      <span className="lp-price-now">{formatTaka(unit.price)}</span>
      {was ? (
        <>
          <del className="lp-price-was">{formatTaka(was)}</del>
          <span className="lp-price-save">Save {formatTaka(was - unit.price)}</span>
        </>
      ) : null}
    </div>
  );
}

function OrderButton({ label, className = '' }: { label: string; className?: string }) {
  const { unit, setBuyNowOpen } = useProduct();
  return (
    <button
      type="button"
      className={`btn primary-btn lp-cta ${className}`}
      disabled={!unit.inStock}
      onClick={() => setBuyNowOpen(true)}
    >
      {unit.inStock ? label : 'Sold out'}
    </button>
  );
}

/** Landing page hero: image, headline, price, selling points and the order buttons. */
export function LandingHero({
  headline,
  subheadline,
  heroImage,
  highlights,
  ctaText,
}: {
  headline: string;
  subheadline: string | null;
  heroImage: string | null;
  highlights: string[];
  ctaText: string;
}) {
  const { product, unit } = useProduct();
  const store = useStoreSettings();
  const image = heroImage ?? unit.image;
  return (
    <section className="lp-hero">
      <div className="container lp-hero-inner">
        {image ? (
          <div className="lp-hero-media">
            <img src={image} alt={product.name} />
          </div>
        ) : null}
        <div className="lp-hero-content">
          <h1 className="lp-headline">{headline}</h1>
          {subheadline ? <p className="lp-subheadline">{subheadline}</p> : null}
          <Price />
          {highlights.length ? (
            <ul className="lp-highlights">
              {highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          ) : null}
          <div className="lp-cta-row">
            <OrderButton label={ctaText} />
            <a href={`tel:${store.phone}`} className="btn lp-call">
              Call {store.phone}
            </a>
            <a
              href={whatsappUrl(store, `Hi, I want to order: ${product.name}`)}
              className="btn lp-whatsapp"
              target="_blank"
              rel="noopener"
            >
              WhatsApp
            </a>
          </div>
          <p className="lp-cod">Cash on delivery · Pay when you receive it</p>
        </div>
      </div>
    </section>
  );
}

/** The last push at the bottom of the page. */
export function LandingClosingCta({ headline, ctaText }: { headline: string; ctaText: string }) {
  return (
    <section className="lp-closing">
      <div className="container">
        <p className="lp-closing-title">{headline}</p>
        <Price />
        <OrderButton label={ctaText} />
        <p className="lp-cod">Cash on delivery · Pay when you receive it</p>
      </div>
    </section>
  );
}

/** Phones: the price and the order button stay at the bottom of the screen. */
export function LandingStickyBar({ ctaText }: { ctaText: string }) {
  return (
    <div className="lp-sticky">
      <Price />
      <OrderButton label={ctaText} />
    </div>
  );
}
