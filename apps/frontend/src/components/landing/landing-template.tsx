'use client';

import {
  bundleDisplay,
  type CheckoutQuote,
  DISTRICTS,
  MAX_QUANTITY_PER_ITEM,
  type PublicLandingPage,
  type PublicStoreSettings,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState, useTransition } from 'react';
import {
  checkoutSessionKey,
  resetCheckoutSession,
  saveDraft,
} from '@/components/store/checkout/incomplete';
import {
  ORDER_FIELDS,
  ORDER_RULES,
  type OrderField,
  confirmationUrl,
  normalizePhone,
} from '@/components/store/checkout/order-form';
import { placeOrder } from '@/lib/checkout-actions';
import { quoteCheckout } from '@/lib/checkout-quote';
import { countLandingView } from '@/lib/landing-actions';
import { trackEvent } from '@/lib/tracking';

/** "৳1,150" */
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
/** Bangla digits (the template writes counts and the countdown in Bangla). */
const bn = (v: number | string) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]!);
const SORTED = [...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name));
const MESSAGES: Record<OrderField, string> = {
  name: 'আপনার নাম লিখুন',
  phone: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (01XXXXXXXXX)',
  district: 'আপনার জেলা নির্বাচন করুন',
  address: 'পুরো ঠিকানা লিখুন (বাসা, রোড, এলাকা, থানা)',
};

const Check = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m5 12.5 4.5 4.5L19 7.5"
    />
  </svg>
);
const WA_PATH =
  'M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.44 9.45-9.44 2.52 0 4.9.99 6.68 2.77a9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.46 9.44m8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.78.7.67 5.8.67 12.07c0 2 .52 3.96 1.52 5.69L.57 23.7l6.07-1.6a11.33 11.33 0 0 0 5.42 1.38h.01c6.27 0 11.38-5.1 11.38-11.38 0-3.04-1.18-5.9-3.33-8.05';
const CALL_PATH =
  'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z';

/** Seconds left until midnight in Bangladesh (the daily offer). */
const secondsToMidnight = () => {
  const d = new Date(Date.now() + 6 * 3600_000);
  return 86_400 - (d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds());
};

function Countdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(secondsToMidnight());
    const first = window.setTimeout(tick, 0);
    const t = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, []);
  const cell = (v: number | null, label: string) => (
    <div className="lp-countdown__box">
      <span className="lp-countdown__number">
        {v === null ? '০০' : bn(String(v).padStart(2, '0'))}
      </span>
      <span className="lp-countdown__label">{label}</span>
    </div>
  );
  return (
    <section className="lp-countdown">
      <div className="lp-countdown__inner">
        <h2 className="lp-countdown__title">Offer ends soon – order today!</h2>
        <div className="lp-countdown__clock">
          {cell(left === null ? null : Math.floor(left / 3600), 'ঘন্টা')}
          {cell(left === null ? null : Math.floor((left % 3600) / 60), 'মিনিট')}
          {cell(left === null ? null : left % 60, 'সেকেন্ড')}
        </div>
      </div>
    </section>
  );
}

/** Photo carousel with thumbnails and a zoom button (template data-carousel). */
function Carousel({
  images,
  alt,
  onZoom,
}: {
  images: string[];
  alt: string;
  onZoom: (src: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [edge, setEdge] = useState({ start: true, end: images.length < 2 });
  const step = () => {
    const slides = track.current?.children;
    if (!slides || slides.length < 2) return track.current?.clientWidth ?? 0;
    return (slides[1] as HTMLElement).offsetLeft - (slides[0] as HTMLElement).offsetLeft;
  };
  const sync = () => {
    const t = track.current;
    if (!t) return;
    setEdge({ start: t.scrollLeft <= 2, end: t.scrollLeft >= t.scrollWidth - t.clientWidth - 2 });
    setActive(Math.min(Math.round(t.scrollLeft / Math.max(1, step())), images.length - 1));
  };
  const go = (i: number) => {
    const slides = track.current?.children;
    if (!slides?.[i]) return;
    track.current!.scrollTo({
      left: (slides[i] as HTMLElement).offsetLeft - (slides[0] as HTMLElement).offsetLeft,
      behavior: 'smooth',
    });
  };
  return (
    <section className="lp-carousel-section">
      <div className="lp-carousel-wrap">
        <div className="lp-carousel-header">
          <h2 className="lp-carousel-title">Take a closer look</h2>
        </div>
        <div className="lp-carousel">
          <button
            type="button"
            className="lp-carousel__nav lp-carousel__nav--prev"
            aria-label="Previous photo"
            disabled={edge.start}
            onClick={() => track.current?.scrollBy({ left: -step(), behavior: 'smooth' })}
          >
            ‹
          </button>
          <div
            className="lp-carousel__track"
            ref={track}
            onScroll={() => requestAnimationFrame(sync)}
          >
            {images.map((src) => (
              <div key={src} className="lp-carousel__card">
                <img src={src} alt={alt} loading="lazy" decoding="async" />
                <button
                  type="button"
                  className="lp-carousel__zoom"
                  aria-label="View larger photo"
                  onClick={() => onZoom(src)}
                >
                  ⤢
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="lp-carousel__nav lp-carousel__nav--next"
            aria-label="Next photo"
            disabled={edge.end}
            onClick={() => track.current?.scrollBy({ left: step(), behavior: 'smooth' })}
          >
            ›
          </button>
        </div>
        <div className="lp-carousel-thumbs">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              className={i === active ? 'lp-thumb is-active' : 'lp-thumb'}
              aria-label={`Show photo ${i + 1}`}
              onClick={() => go(i)}
            >
              <img src={src} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** YouTube / Facebook video (YouTube loads only when tapped, like the template). */
function Video({ url }: { url: string }) {
  const yt = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{6,})/,
  )?.[1];
  const [playing, setPlaying] = useState(false);
  const fb = /facebook\.com|fb\.watch/.test(url);
  return (
    <section className="lp-section">
      <div className="lp-container lp-narrow">
        <div className="lp-heading">
          <h2>Watch the video</h2>
        </div>
        {yt ? (
          <div
            className="lp-video"
            style={{ cursor: playing ? 'default' : 'pointer' }}
            onClick={() => setPlaying(true)}
          >
            {playing ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`}
                title="Product video"
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              ></iframe>
            ) : (
              <>
                <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" />
                <span className="lp-video__play" aria-label="Play video">
                  ▶
                </span>
              </>
            )}
          </div>
        ) : fb ? (
          <div className="lp-video">
            <iframe
              src={`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`}
              title="Product video"
              allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
              allowFullScreen
            ></iframe>
          </div>
        ) : (
          <div className="lp-center">
            <a className="lp-btn" href={url} target="_blank" rel="noopener">
              Watch the video
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

/** The landing page (template "landing", class for class), on the real product and checkout. */
export function LandingTemplate({
  page,
  store,
}: {
  page: PublicLandingPage;
  store: PublicStoreSettings;
}) {
  const router = useRouter();
  const product = page.product;
  const inStock = product.variants.filter((v) => v.stock > 0);
  const [variantId, setVariantId] = useState<string | null>(
    product.options.length ? (inStock[0]?.id ?? null) : null,
  );
  const variant = product.variants.find((v) => v.id === variantId);
  const price = variant?.price ?? product.price;
  const compare = variant?.compareAtPrice ?? product.compareAtPrice;
  const was = compare && compare > price ? compare : null;
  const stock = product.options.length ? (variant?.stock ?? 0) : product.stock;
  const images = product.images.map((i) => i.url).filter(Boolean);
  const hero = page.heroImage ?? images[0] ?? null;

  const [values, setValues] = useState({ name: '', phone: '', district: '', address: '' });
  const [errors, setErrors] = useState<Partial<Record<OrderField, string>>>({});
  // Landing pages → "Bundle & Save": the product's own bundle offers are the only choices
  const bundles = [...product.bundles].sort((a, b) => a.quantity - b.quantity);
  const [packs, setPacks] = useState(
    () => (bundles.find((b) => b.isDefault) ?? bundles[0])?.quantity ?? 1,
  );
  const [addUpsell, setAddUpsell] = useState(false);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [placing, startPlacing] = useTransition();
  const [zoom, setZoom] = useState<string | null>(null);
  const [sticky, setSticky] = useState(false);
  const lightbox = useRef<HTMLDialogElement>(null);
  const tracked = useRef(false);
  const maxPacks = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, stock || 1));

  const items = [
    { productId: product.id, variantId, quantity: packs },
    ...(addUpsell && page.upsell
      ? [{ productId: page.upsell.productId, variantId: page.upsell.variantId, quantity: 1 }]
      : []),
  ];
  const itemsKey = JSON.stringify(items);

  // one view per browser session
  useEffect(() => {
    const key = `lp-view:${page.slug}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
    } catch {
      // storage blocked: count anyway
    }
    void countLandingView(page.slug);
  }, [page.slug]);

  // exact prices from the API (offer price, upsell, delivery by district)
  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      const r = await quoteCheckout(
        JSON.parse(itemsKey),
        values.district || null,
        null,
        null,
        page.id,
      );
      if (cancelled) return;
      if ('quote' in r) {
        setQuote(r.quote);
        setAlert(null);
      } else setAlert(r.error);
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [itemsKey, values.district, page.id]);

  // the order panel's "Incomplete orders" once a valid phone is typed
  useEffect(() => {
    saveDraft({ ...values, items: JSON.parse(itemsKey) });
  }, [values, itemsKey]);

  // sticky bar: after the hero, hidden at the order form (template data-sticky-bar)
  useEffect(() => {
    const heroEl = document.querySelector('.lp-hero');
    const order = document.getElementById('order');
    if (!('IntersectionObserver' in window)) return;
    const state = { pastHero: !heroEl, atOrder: false };
    const update = () => setSticky(state.pastHero && !state.atOrder);
    const a = new IntersectionObserver(([e]) => {
      state.pastHero = !e!.isIntersecting && e!.boundingClientRect.top < 0;
      update();
    });
    const b = new IntersectionObserver(
      ([e]) => {
        state.atOrder = e!.isIntersecting;
        update();
      },
      { rootMargin: '0px 0px -30% 0px' },
    );
    if (heroEl) a.observe(heroEl);
    if (order) b.observe(order);
    return () => {
      a.disconnect();
      b.disconnect();
    };
  }, []);

  useEffect(() => {
    if (zoom) lightbox.current?.showModal();
  }, [zoom]);

  const set = (k: OrderField, v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k] && ORDER_RULES[k](v)) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const main = quote?.lines.find((l) => l.productId === product.id);
  const linePrice = main?.lineSubtotal ?? price * packs;
  const chosen = bundles.find((b) => b.quantity === packs) ?? null;
  const chosenShow = chosen ? bundleDisplay(price, chosen) : null;
  const saving = chosenShow
    ? Math.max(0, (chosenShow.compareAt ?? price * packs) - linePrice)
    : was
      ? (was - price) * packs
      : 0;
  const zone = values.district ? (quote?.zone ?? null) : null;
  const total = quote?.total ?? null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = Object.fromEntries(
      ORDER_FIELDS.filter((f) => !ORDER_RULES[f](values[f])).map((f) => [f, MESSAGES[f]]),
    ) as Partial<Record<OrderField, string>>;
    setErrors(found);
    const first = ORDER_FIELDS.find((f) => found[f]);
    if (first) {
      document
        .getElementById(`lp-${first}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (product.options.length && !variantId) {
      setAlert('একটি অপশন নির্বাচন করুন');
      return;
    }
    setAlert(null);
    startPlacing(async () => {
      const r = await placeOrder({
        mode: 'buy_now',
        items,
        customerName: values.name.trim(),
        phone: normalizePhone(values.phone),
        address: values.address.trim(),
        district: values.district,
        couponCode: null,
        landingPageId: page.id,
        sessionKey: checkoutSessionKey() || null,
      });
      if ('errors' in r) {
        setAlert(r.errors[0] ?? 'Something went wrong. Please try again or call us.');
        return;
      }
      resetCheckoutSession();
      router.push(confirmationUrl(r.order));
    });
  };

  const waText = `Hi, I want to know about this product: ${product.name}`;
  const features: [string, string, string][] = [
    ['💵', 'Cash on delivery', 'See the product first, then pay the delivery person.'],
    [
      '🚚',
      'Delivery all over Bangladesh',
      `Inside Dhaka ${tk(store.deliveryInsideDhaka)}, outside Dhaka ${tk(store.deliveryOutsideDhaka)}.`,
    ],
    ['🔍', 'Check before you pay', 'Open the parcel in front of the rider and check it.'],
    ['📞', 'Order by phone', `Call ${store.phone} or message us on WhatsApp.`],
  ];

  return (
    <>
      <div className="lp-announcement">
        Cash on delivery all over Bangladesh · Check the product before you pay
      </div>
      <header className="lp-header">
        <div className="lp-container lp-header__inner">
          <a href="/" className="lp-logo" aria-label={store.name}>
            <img src={store.logo} alt={store.name} decoding="async" />
          </a>
          <a href="#order" className="lp-header__btn">
            {page.ctaText}
          </a>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-container lp-hero__row">
            <div className="lp-hero__content">
              <h1 className="lp-hero__title">{page.headline}</h1>
              {page.subheadline ? <p className="lp-hero__description">{page.subheadline}</p> : null}
              {page.highlights.length ? (
                <ul className="lp-checks">
                  {page.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              ) : null}
              <div className="lp-price">
                <span className="lp-price__now">{tk(price)}</span>
                {was ? (
                  <>
                    <s className="lp-price__was">{tk(was)}</s>
                    <span className="lp-price__save">
                      {Math.round((1 - price / was) * 100)}% ছাড়
                    </span>
                  </>
                ) : null}
              </div>
              {product.ratingCount || product.soldCount ? (
                <div className="lp-stats">
                  {product.ratingCount ? (
                    <div className="lp-stats__item">
                      <span className="lp-stats__icon" aria-hidden="true">
                        ⭐
                      </span>
                      <span className="lp-stats__info">
                        <span className="lp-stats__value">
                          {(product.ratingAverage ?? 0).toFixed(1)}
                        </span>
                        <span className="lp-stats__label">{product.ratingCount} reviews</span>
                      </span>
                    </div>
                  ) : null}
                  {product.soldCount ? (
                    <div className="lp-stats__item">
                      <span className="lp-stats__icon" aria-hidden="true">
                        📦
                      </span>
                      <span className="lp-stats__info">
                        <span className="lp-stats__value">{bn(product.soldCount)}+</span>
                        <span className="lp-stats__label">পিস বিক্রি হয়েছে</span>
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="lp-hero__cta">
                <a href="#order" className="lp-btn lp-btn--hero">
                  {page.ctaText}
                </a>
              </div>
            </div>
            {hero ? (
              <div className="lp-hero__media">
                <img src={hero} alt={product.name} fetchPriority="high" decoding="async" />
                {page.offerText ? <span className="lp-hero__badge">{page.offerText}</span> : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="lp-trust">
          <div className="lp-container lp-trust__row">
            {['Cash on delivery', 'Fast delivery', 'Check before you pay', 'Order by phone'].map(
              (t) => (
                <span key={t} className="lp-trust__item">
                  <Check /> {t}
                </span>
              ),
            )}
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-heading">
              <h2>Why customers love it</h2>
            </div>
            <div className="lp-features">
              {features.map(([icon, title, text]) => (
                <div key={title} className="lp-feature">
                  <span className="lp-feature__icon">{icon}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            <div className="lp-center">
              <a href="#order" className="lp-btn">
                {page.ctaText}
              </a>
            </div>
          </div>
        </section>

        {page.bodyHtml ? (
          <section className="lp-section lp-section--alt">
            <div className="lp-container lp-narrow">
              {/* sanitized by the API (same allowlist as product descriptions) */}
              <div className="lp-richtext" dangerouslySetInnerHTML={{ __html: page.bodyHtml }} />
            </div>
          </section>
        ) : null}

        {page.videoUrl ? <Video url={page.videoUrl} /> : null}

        {images.length ? <Carousel images={images} alt={product.name} onZoom={setZoom} /> : null}

        {page.showCountdown ? <Countdown /> : null}

        {page.reviews.length ? (
          <section className="lp-section">
            <div className="lp-container">
              <div className="lp-heading">
                <h2>What our customers say</h2>
              </div>
              <div className="lp-reviews">
                {page.reviews.map((r, i) => (
                  <figure key={i} className="lp-review">
                    <span className="lp-stars" aria-label={`${r.rating} out of 5`}>
                      {'★'.repeat(r.rating)}
                      <span className="lp-stars__off" style={{ opacity: 0.25 }}>
                        {'★'.repeat(5 - r.rating)}
                      </span>
                    </span>
                    <blockquote>{r.body}</blockquote>
                    <figcaption>
                      <span className="lp-review__avatar">
                        {r.name.trim().charAt(0).toUpperCase()}
                      </span>{' '}
                      {r.name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="lp-order-section" id="order">
          <div className="lp-order-container">
            <h2 className="lp-order-title">Order now – pay on delivery</h2>
            <p className="lp-order-sub">
              Fill in your name, number and address. We will call you to confirm.
            </p>
            <form
              className="lp-order-form"
              noValidate
              onSubmit={submit}
              onFocus={() => {
                if (tracked.current) return;
                tracked.current = true;
                trackEvent('InitiateCheckout', {
                  value: linePrice,
                  contentIds: [product.id],
                  numItems: packs,
                });
              }}
            >
              {alert ? <p className="lp-alert">{alert}</p> : null}
              <div className="lp-order-wrapper">
                <div className="lp-order-left">
                  <fieldset className="lp-field">
                    <legend className="lp-label">পরিমাণ নির্বাচন করুন *</legend>
                    <div className="lp-variation-group">
                      {bundles.length ? (
                        bundles.map((b) => {
                          const show = bundleDisplay(price, b);
                          return (
                            <label className="lp-variation" key={b.quantity}>
                              <input
                                type="radio"
                                name="offer"
                                className="lp-variation__radio"
                                checked={packs === b.quantity}
                                disabled={b.quantity > maxPacks}
                                onChange={() => setPacks(b.quantity)}
                              />
                              <span className="lp-variation__btn">
                                <span className="lp-variation__dot" aria-hidden="true"></span>
                                <span className="lp-variation__name">
                                  {b.title}
                                  {b.badge ? ` · ${b.badge}` : ''}
                                  {show.savePercent ? ` (${bn(show.savePercent)}% ছাড়)` : ''}
                                </span>
                                <span className="lp-variation__price">
                                  {show.compareAt && show.compareAt > show.total ? (
                                    <s>{tk(show.compareAt)}</s>
                                  ) : null}
                                  <span>{tk(show.total)}</span>
                                </span>
                              </span>
                            </label>
                          );
                        })
                      ) : (
                        <label className="lp-variation">
                          <input
                            type="radio"
                            name="offer"
                            className="lp-variation__radio"
                            checked
                            readOnly
                          />
                          <span className="lp-variation__btn">
                            <span className="lp-variation__dot" aria-hidden="true"></span>
                            <span className="lp-variation__name">1 piece</span>
                            <span className="lp-variation__price">
                              {was ? <s>{tk(was)}</s> : null}
                              <span>{tk(price)}</span>
                            </span>
                          </span>
                        </label>
                      )}
                      {page.upsell ? (
                        <label className="lp-variation">
                          <input
                            type="checkbox"
                            className="lp-variation__radio"
                            checked={addUpsell}
                            onChange={(e) => setAddUpsell(e.target.checked)}
                          />
                          <span className="lp-variation__btn">
                            <span className="lp-variation__dot" aria-hidden="true"></span>
                            <span className="lp-variation__name">সাথে নিন: {page.upsell.name}</span>
                            <span className="lp-variation__price">
                              <span>+{tk(page.upsell.price)}</span>
                            </span>
                          </span>
                        </label>
                      ) : null}
                    </div>
                  </fieldset>
                  {product.options.length ? (
                    <div className="lp-field">
                      <label className="lp-label" htmlFor="lp-variant">
                        {product.options.map((o) => o.name).join(' / ')} *
                      </label>
                      <select
                        id="lp-variant"
                        className="lp-input"
                        value={variantId ?? ''}
                        onChange={(e) => setVariantId(e.target.value || null)}
                      >
                        {product.variants.map((v) => (
                          <option key={v.id} value={v.id} disabled={v.stock <= 0}>
                            {v.title}
                            {v.stock <= 0 ? ' (স্টক নেই)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="lp-field">
                    <label className="lp-label" htmlFor="lp-name">
                      নাম *
                    </label>
                    <input
                      id="lp-name"
                      className="lp-input"
                      required
                      maxLength={100}
                      autoComplete="name"
                      placeholder="আপনার নাম লিখুন"
                      aria-invalid={errors.name ? true : undefined}
                      value={values.name}
                      onChange={(e) => set('name', e.target.value)}
                    />
                    {errors.name ? <p className="field-error">{errors.name}</p> : null}
                  </div>
                  <div className="lp-field">
                    <label className="lp-label" htmlFor="lp-phone">
                      মোবাইল নাম্বার *
                    </label>
                    <input
                      id="lp-phone"
                      className="lp-input"
                      type="tel"
                      inputMode="tel"
                      required
                      autoComplete="tel"
                      placeholder="01XXXXXXXXX"
                      aria-invalid={errors.phone ? true : undefined}
                      value={values.phone}
                      onChange={(e) => set('phone', e.target.value)}
                    />
                    {errors.phone ? <p className="field-error">{errors.phone}</p> : null}
                  </div>
                  <div className="lp-field">
                    <label className="lp-label" htmlFor="lp-district">
                      জেলা *
                    </label>
                    <select
                      id="lp-district"
                      className="lp-input"
                      required
                      aria-invalid={errors.district ? true : undefined}
                      value={values.district}
                      onChange={(e) => set('district', e.target.value)}
                    >
                      <option value="">আপনার জেলা নির্বাচন করুন</option>
                      {SORTED.map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.bn} ({d.name})
                        </option>
                      ))}
                    </select>
                    {errors.district ? <p className="field-error">{errors.district}</p> : null}
                  </div>
                  <div className="lp-field">
                    <label className="lp-label" htmlFor="lp-address">
                      ঠিকানা *
                    </label>
                    <input
                      id="lp-address"
                      className="lp-input"
                      required
                      maxLength={500}
                      autoComplete="street-address"
                      placeholder="বাসা, রোড, এলাকা, থানা"
                      aria-invalid={errors.address ? true : undefined}
                      value={values.address}
                      onChange={(e) => set('address', e.target.value)}
                    />
                    {errors.address ? <p className="field-error">{errors.address}</p> : null}
                  </div>
                </div>

                <div className="lp-order-right">
                  <div className="lp-summary">
                    <div className="lp-summary__head">
                      <h3 className="lp-summary__title">পণ্যের বিবরণ</h3>
                      {stock > 0 && stock <= 10 ? (
                        <span className="lp-blink-alert">🚨 মাত্র {bn(stock)}টি বাকি!</span>
                      ) : null}
                    </div>
                    <div className="lp-summary__item">
                      <span className="lp-summary__thumb">
                        {variant?.imageUrl || images[0] ? (
                          <img
                            src={variant?.imageUrl ?? images[0]}
                            alt={product.name}
                            loading="lazy"
                          />
                        ) : null}
                      </span>
                      <div className="lp-summary__details">
                        <span className="lp-summary__name">{product.name}</span>
                        <span className="lp-summary__package">
                          {variant ? `${variant.title} · ` : ''}
                          {chosen ? chosen.title : packs > 1 ? `1 piece × ${bn(packs)}` : '1 piece'}
                        </span>
                        {chosen ? null : (
                          <div className="lp-summary__qty">
                            <span className="lp-summary__qty-label">পরিমাণ</span>
                            <div className="lp-qty">
                              <button
                                type="button"
                                className="lp-qty__btn lp-qty__btn--minus"
                                aria-label="কমান"
                                disabled={packs <= 1}
                                onClick={() => setPacks((p) => Math.max(1, p - 1))}
                              >
                                −
                              </button>
                              <span className="lp-qty__value" aria-live="polite">
                                {bn(packs)}
                              </span>
                              <button
                                type="button"
                                className="lp-qty__btn lp-qty__btn--plus"
                                aria-label="বাড়ান"
                                disabled={packs >= maxPacks}
                                onClick={() => setPacks((p) => Math.min(maxPacks, p + 1))}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                      <span className="lp-summary__line-total">{tk(linePrice)}</span>
                    </div>
                    <dl className="lp-summary__rows">
                      <div className="lp-summary__row">
                        <dt>পণ্যের দাম</dt>
                        <dd>{quote ? tk(quote.subtotal) : '—'}</dd>
                      </div>
                      {saving > 0 ? (
                        <div className="lp-summary__row lp-summary__row--save">
                          <dt>আপনার সাশ্রয়</dt>
                          <dd>{tk(saving)}</dd>
                        </div>
                      ) : null}
                      <div className="lp-summary__row">
                        <dt>ডেলিভারি খরচ</dt>
                        <dd>
                          {!values.district
                            ? 'জেলা নির্বাচন করুন'
                            : quote?.freeShipping
                              ? 'ফ্রি'
                              : quote && zone
                                ? tk(quote.shipping)
                                : '—'}
                        </dd>
                      </div>
                      <div className="lp-summary__row lp-summary__row--total">
                        <dt>সর্বমোট</dt>
                        <dd>{total === null ? '—' : tk(total)}</dd>
                      </div>
                    </dl>
                    <div className="lp-payment">
                      <h4 className="lp-payment__title">পেমেন্ট পদ্ধতি</h4>
                      <label className="lp-payment__option">
                        <input type="radio" checked disabled readOnly />
                        <span>Cash On Delivery</span>
                      </label>
                      <p className="lp-payment__note">ডেলিভারির সময় নগদ অর্থ প্রদান করুন।</p>
                    </div>
                    <button type="submit" className="lp-submit" disabled={placing || stock <= 0}>
                      <span>
                        {stock <= 0 ? 'Sold out' : placing ? 'অর্ডার করা হচ্ছে…' : 'Confirm order'}
                      </span>
                      <span className="lp-submit__total">
                        {!placing && total !== null && stock > 0
                          ? Math.round(total).toLocaleString('en-US')
                          : ''}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </section>

        {page.faqs.length ? (
          <section className="lp-section lp-section--alt">
            <div className="lp-container lp-narrow">
              <div className="lp-heading">
                <h2>Frequently asked questions</h2>
              </div>
              <div className="lp-faq">
                {page.faqs.map((f, i) => (
                  <details key={f.question} open={i === 0}>
                    <summary>{f.question}</summary>
                    <p>{f.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer__inner">
          <nav className="lp-footer__links" aria-label="Footer">
            <a href="/policies/privacy-policy">প্রাইভেসি পলিসি</a>
            <a href="/contact">যোগাযোগ</a>
            <a href="/">
              © {new Date().getFullYear()} {store.name}
            </a>
            <a href={`tel:${store.phone}`}>{store.phone}</a>
          </nav>
        </div>
      </footer>

      <div className="lp-float">
        {page.showWhatsapp ? (
          <a
            href={`https://wa.me/${store.whatsapp}?text=${encodeURIComponent(waText)}`}
            className="lp-float__btn lp-float__btn--wa"
            target="_blank"
            rel="noopener"
            aria-label="Chat on WhatsApp"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d={WA_PATH} />
            </svg>
          </a>
        ) : null}
        <a
          href={`tel:${store.phone}`}
          className="lp-float__btn lp-float__btn--call"
          aria-label="Call us"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d={CALL_PATH} />
          </svg>
        </a>
      </div>

      <div className={sticky ? 'lp-sticky is-visible' : 'lp-sticky'}>
        <div>
          <span className="lp-sticky__price">{tk(price)}</span> {was ? <s>{tk(was)}</s> : null}
        </div>
        <a href="#order" className="lp-btn">
          {page.ctaText}
        </a>
      </div>

      <dialog
        className="lp-lightbox"
        ref={lightbox}
        onClose={() => setZoom(null)}
        onClick={(e) => e.target === e.currentTarget && lightbox.current?.close()}
      >
        <form method="dialog">
          <button className="lp-lightbox__close" aria-label="Close">
            ×
          </button>
        </form>
        {zoom ? <img src={zoom} alt={product.name} /> : null}
      </dialog>
    </>
  );
}
