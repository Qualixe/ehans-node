'use client';

import {
  type AdminLandingPage,
  bundleDisplay,
  type DeliveryOfferDto,
  LANDING_CHECKOUT_SHORTCODE,
  LANDING_LIMITS,
  type LandingProductChoice,
  type LandingStats,
  type LandingStatus,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  duplicateLanding,
  removeLanding,
  saveLanding,
  setLandingStatus,
} from '@/app/admin/(panel)/landing-pages/actions';
import { Icon } from '../demo-icon';
import { ConfirmModal } from '../panel/order-modals';
import { Modal, tk, ToastProvider, useCopy, useToast } from '../panel/panel-ui';

const STATUS: Record<LandingStatus, [string, string]> = {
  live: ['Live', 't-confirmed'],
  draft: ['Draft', 't-returned'],
  paused: ['Paused', 't-hold'],
};
const slugify = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

type Fees = { inside: number; outside: number };

export function LandingPagesScreen(props: {
  pages: AdminLandingPage[];
  stats: Record<string, LandingStats>;
  products: LandingProductChoice[];
  store: string;
  deliveryOffers: DeliveryOfferDto[];
  fees: Fees;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Growth → Landing pages (demo pageLanding). */
function Screen({
  pages,
  stats,
  products,
  store,
  deliveryOffers,
  fees,
  manage,
}: {
  pages: AdminLandingPage[];
  stats: Record<string, LandingStats>;
  products: LandingProductChoice[];
  store: string;
  deliveryOffers: DeliveryOfferDto[];
  fees: Fees;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const copy = useCopy();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<AdminLandingPage | 'new' | null>(null);
  const byId = new Map(products.map((p) => [p.id, p]));
  const statOf = (id: string) => stats[id] ?? { orders: 0, delivered: 0, value: 0 };
  const visits = pages.reduce((n, p) => n + p.visits, 0);
  const orders = pages.reduce((n, p) => n + statOf(p.id).orders, 0);
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn();
      toast(r.ok ? msg : (r.error ?? 'Failed'));
      if (r.ok) router.refresh();
    });

  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--ok)' }}>
          <div className="lbl">
            <Icon name="globe" />
            Live pages
          </div>
          <div className="val num">{pages.filter((p) => p.status === 'live').length}</div>
          <div className="hint">{pages.length} pages in total</div>
        </div>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--info)' }}>
          <div className="lbl">
            <Icon name="users" />
            Visitors
          </div>
          <div className="val num">{visits.toLocaleString('en-IN')}</div>
          <div className="hint">From ads and links</div>
        </div>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--brand)' }}>
          <div className="lbl">
            <Icon name="bag" />
            Orders
          </div>
          <div className="val num">{orders}</div>
          <div className="hint">Placed on landing pages</div>
        </div>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--warn)' }}>
          <div className="lbl">
            <Icon name="hist" />
            Conversion
          </div>
          <div className="val num">{((orders / Math.max(1, visits)) * 100).toFixed(1)}%</div>
          <div className="hint">Orders ÷ visitors</div>
        </div>
      </div>

      {manage ? (
        <div className="card lp-cta">
          <div style={{ flex: 1 }}>
            <h2 className="section-title">Build a landing page</h2>
            <p className="small muted" style={{ margin: '4px 0 0' }}>
              Pick a product, write a headline and benefits, add FAQ, video, countdown and an
              upsell. The order form with cash on delivery is built in.
            </p>
          </div>
          <button type="button" className="btn primary" onClick={() => setEditing('new')}>
            <Icon name="plus" />
            New landing page
          </button>
        </div>
      ) : null}

      <div className="lp-grid">
        {pages.map((x) => {
          const p = byId.get(x.productId);
          const s = statOf(x.id);
          const cr = (s.orders / Math.max(1, x.visits)) * 100;
          const price = x.offerPrice ?? p?.price ?? 0;
          const was = x.regularPrice ?? (x.offerPrice === null ? p?.compareAtPrice : null);
          return (
            <div key={x.id} className="card lp">
              <div className="lp-shot" style={{ ['--c' as string]: 'var(--brand)' }}>
                {x.product?.image ? (
                  <img className="lp-thumb" src={x.product.image} alt="" />
                ) : null}
                <span
                  className={`pill ${STATUS[x.status][1]}`}
                  style={{ position: 'absolute', top: 10, right: 10 }}
                >
                  <span className="dot"></span>
                  {STATUS[x.status][0]}
                </span>
                <b>{x.headline}</b>
                <span className="lp-price">
                  {tk(price)} {was ? <s>{tk(was)}</s> : null}
                </span>
              </div>
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="small muted num">
                  /lp/{x.slug}
                  {x.product && !x.product.isActive ? ' · product is switched off' : ''}
                </div>
                <div className="mstats">
                  <div>
                    <b className="num">{x.visits.toLocaleString('en-IN')}</b>
                    <span>visitors</span>
                  </div>
                  <div>
                    <b className="num">{s.orders}</b>
                    <span>orders</span>
                  </div>
                  <div>
                    <b
                      className="num"
                      style={{
                        color: cr >= 3 ? 'var(--ok)' : cr >= 1.5 ? 'var(--warn)' : 'var(--bad)',
                      }}
                    >
                      {cr.toFixed(1)}%
                    </b>
                    <span>conversion</span>
                  </div>
                </div>
                <div className="row">
                  {manage ? (
                    <button type="button" className="btn sm" onClick={() => setEditing(x)}>
                      <Icon name="edit" />
                      Edit
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => copy(`${window.location.origin}/lp/${x.slug}`, 'Link copied')}
                  >
                    <Icon name="copy" />
                    Copy link
                  </button>
                  {manage ? (
                    <>
                      <button
                        type="button"
                        className="btn sm"
                        disabled={pending}
                        onClick={() =>
                          act(
                            () => setLandingStatus(x.id, x.status === 'live' ? 'paused' : 'live'),
                            x.status === 'live' ? 'Page paused' : 'Page is live',
                          )
                        }
                      >
                        <Icon name={x.status === 'live' ? 'pause' : 'check'} />
                        {x.status === 'live' ? 'Pause' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        className="ibtn sm"
                        title="Duplicate page"
                        disabled={pending}
                        onClick={() => act(() => duplicateLanding(x.id), 'Copy created as draft')}
                      >
                        <Icon name="dup" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
        {!pages.length ? (
          <div className="card empty" style={{ gridColumn: '1 / -1' }}>
            No landing pages yet.
          </div>
        ) : null}
      </div>

      {editing ? (
        <LandingEditor
          page={editing === 'new' ? null : editing}
          products={products}
          store={store}
          deliveryOffers={deliveryOffers}
          fees={fees}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            toast(msg);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- editor popup (demo openLanding)

interface Draft {
  headline: string;
  title: string;
  productId: string;
  slug: string;
  offerPrice: string;
  regularPrice: string;
  offerText: string;
  upsellProductId: string;
  benefits: string;
  faq: string;
  videoUrl: string;
  showCountdown: boolean;
  showReviews: boolean;
  showWhatsapp: boolean;
  showBundles: boolean;
  /** Custom HTML: the admin's own page, its [checkout] shortcode = the order form */
  useHtml: boolean;
  customHtml: string;
  status: LandingStatus;
  subheadline: string;
  ctaText: string;
  metaDescription: string;
}

/** "Free delivery" / "৳50 / ৳80" for one delivery offer (demo drValue). */
const offerValue = (o: DeliveryOfferDto) =>
  o.kind === 'free'
    ? `Free delivery${o.zone === 'inside' ? ' inside Dhaka' : o.zone === 'outside' ? ' outside Dhaka' : ''}`
    : `${tk(o.insideFee)} / ${tk(o.outsideFee)}`;

function LandingEditor({
  page,
  products,
  store,
  deliveryOffers,
  fees,
  onClose,
  onSaved,
}: {
  page: AdminLandingPage | null;
  products: LandingProductChoice[];
  store: string;
  deliveryOffers: DeliveryOfferDto[];
  fees: Fees;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const toast = useToast();
  const pageOffers = page
    ? deliveryOffers.filter((o) => o.target === 'landing' && o.landingPageIds.includes(page.id))
    : [];
  const sellable = products.filter((p) => p.isActive || p.id === page?.productId);
  const first = sellable[0];
  const [d, setD] = useState<Draft>(() => ({
    headline: page?.headline ?? '',
    title: page?.title ?? '',
    productId: page?.productId || first?.id || '',
    slug: page?.slug ?? '',
    offerPrice: page ? String(page.offerPrice ?? '') : String(first?.price ?? ''),
    regularPrice: page ? String(page.regularPrice ?? '') : String(first?.compareAtPrice ?? ''),
    offerText: page?.offerText ?? '',
    upsellProductId: page?.upsellProductId ?? '',
    benefits: (page?.highlights ?? []).join('\n'),
    faq: (page?.faqs ?? []).map((f) => `${f.question} | ${f.answer}`).join('\n'),
    videoUrl: page?.videoUrl ?? '',
    showCountdown: page?.showCountdown ?? true,
    showReviews: page?.showReviews ?? true,
    showWhatsapp: page?.showWhatsapp ?? true,
    showBundles: page?.showBundles ?? false,
    useHtml: !!page?.customHtml,
    customHtml: page?.customHtml ?? '',
    status: page?.status ?? 'draft',
    subheadline: page?.subheadline ?? '',
    ctaText: page?.ctaText ?? 'অর্ডার কনফার্ম করুন',
    metaDescription: page?.metaDescription ?? '',
  }));
  const [hero, setHero] = useState<File | null>(null);
  const [removeHero, setRemoveHero] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [deleting, setDeleting] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((s) => ({ ...s, [k]: v }));
  const product = products.find((p) => p.id === d.productId);
  const upsell = products.find((p) => p.id === d.upsellProductId);

  const save = () => {
    if (!d.headline.trim()) return toast('Write a headline');
    if (d.useHtml && !d.customHtml.includes(LANDING_CHECKOUT_SHORTCODE)) {
      return toast(`Put ${LANDING_CHECKOUT_SHORTCODE} in your HTML where the order form goes`);
    }
    const faqs = d.faq
      .split('\n')
      .filter((l) => l.includes('|'))
      .map((l) => {
        const [q, ...a] = l.split('|');
        return { question: q!.trim(), answer: a.join('|').trim() };
      });
    const form = new FormData();
    const fields: Record<string, string> = {
      title: (d.title.trim() || d.headline.trim()).slice(0, 120),
      slug: d.slug.trim() || slugify(d.headline) || 'page',
      productId: d.productId,
      headline: d.headline.trim(),
      subheadline: d.subheadline,
      bodyHtml: page?.bodyHtml ?? '',
      highlights: JSON.stringify(
        d.benefits
          .split('\n')
          .map((b) => b.trim())
          .filter(Boolean),
      ),
      faqs: JSON.stringify(faqs),
      ctaText: d.ctaText.trim() || 'অর্ডার কনফার্ম করুন',
      metaDescription: d.metaDescription,
      status: d.status,
      offerPrice: d.offerPrice,
      regularPrice: d.regularPrice,
      offerText: d.offerText,
      upsellProductId: d.upsellProductId,
      videoUrl: d.videoUrl.trim(),
      showCountdown: d.showCountdown ? '1' : '0',
      showReviews: d.showReviews ? '1' : '0',
      showWhatsapp: d.showWhatsapp ? '1' : '0',
      showBundles: d.showBundles ? '1' : '0',
      customHtml: d.useHtml ? d.customHtml : '',
    };
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    if (hero) form.set('heroImage', hero);
    if (removeHero) form.set('removeHeroImage', '1');
    setError(null);
    start(async () => {
      const r = await saveLanding(page?.id ?? null, form);
      if (!r.ok) return setError(r.error);
      onSaved(page ? 'Landing page saved' : `Landing page saved · /lp/${r.data.slug}`);
    });
  };

  const price = Number(d.offerPrice) || product?.price || 0;
  const was = Number(d.regularPrice) || 0;
  const benefits = d.benefits.split('\n').filter((x) => x.trim());
  const faqs = d.faq.split('\n').filter((x) => x.includes('|'));

  return (
    <>
      <Modal
        size="wide"
        title={page ? 'Edit landing page' : 'New landing page'}
        subtitle="Changes show in the preview"
        onClose={onClose}
        footer={
          <>
            {page ? (
              <button type="button" className="btn danger" onClick={() => setDeleting(true)}>
                <Icon name="trash" />
                Delete
              </button>
            ) : null}
            <span style={{ flex: 1 }}></span>
            {error ? (
              <span
                className="small"
                style={{ color: 'var(--bad)', fontWeight: 600, maxWidth: 420 }}
              >
                {error}
              </span>
            ) : null}
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn primary" disabled={pending} onClick={save}>
              <Icon name="check" />
              {pending ? 'Saving…' : 'Save page'}
            </button>
          </>
        }
      >
        <div className="edit-grid" style={{ gridTemplateColumns: '1fr 330px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="fl">
              Headline
              <input
                className="inp"
                maxLength={200}
                placeholder="What problem does it solve?"
                value={d.headline}
                onChange={(e) => set('headline', e.target.value)}
              />
            </label>
            <label className="tg">
              <input
                type="checkbox"
                checked={d.useHtml}
                onChange={(e) => set('useHtml', e.target.checked)}
              />
              <span></span>
              Use my own HTML page (with the {LANDING_CHECKOUT_SHORTCODE} shortcode)
            </label>
            {d.useHtml ? (
              <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p className="small muted" style={{ margin: 0 }}>
                  Paste the whole HTML page. Write <b>{LANDING_CHECKOUT_SHORTCODE}</b> where the
                  order form should be: it becomes the real checkout (the product below, its
                  bundles, delivery charge, cash on delivery) and orders land in the order panel
                  tagged with this page. Your page runs in a safe frame, so its own scripts
                  can&apos;t reach the shop. Remove your page&apos;s old demo order form and its
                  script. Your buttons can pick a bundle with{' '}
                  <code>EhansCheckout.selectPack(2)</code>; the form uses your <code>--brand</code>{' '}
                  colour and font.
                </p>
                <textarea
                  className="inp"
                  rows={10}
                  spellCheck={false}
                  style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
                  placeholder={`<!doctype html>
<html>…
  <section id="order">${LANDING_CHECKOUT_SHORTCODE}</section>
</html>`}
                  value={d.customHtml}
                  onChange={(e) => set('customHtml', e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <label className="btn sm" style={{ cursor: 'pointer' }}>
                    Load .html file
                    <input
                      type="file"
                      accept=".html,.htm,text/html"
                      hidden
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) set('customHtml', await f.text());
                      }}
                    />
                  </label>
                  <span className="small muted">
                    {(new Blob([d.customHtml]).size / 1024 / 1024).toFixed(2)} MB ·{' '}
                    {d.customHtml.includes(LANDING_CHECKOUT_SHORTCODE)
                      ? `${LANDING_CHECKOUT_SHORTCODE} found`
                      : `${LANDING_CHECKOUT_SHORTCODE} missing`}
                  </span>
                </div>
              </div>
            ) : null}
            <div className="grid2">
              <label className="fl">
                Product
                <select
                  className="inp"
                  value={d.productId}
                  onChange={(e) => {
                    const p = products.find((x) => x.id === e.target.value);
                    setD((s) => ({
                      ...s,
                      productId: e.target.value,
                      offerPrice: p ? String(p.price) : s.offerPrice,
                      regularPrice: p?.compareAtPrice ? String(p.compareAtPrice) : s.regularPrice,
                    }));
                  }}
                >
                  {sellable.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="fl">
                Link (slug)
                <input
                  className="inp"
                  maxLength={80}
                  placeholder={slugify(d.headline) || 'magic-eraser'}
                  value={d.slug}
                  onChange={(e) => set('slug', e.target.value.toLowerCase())}
                />
              </label>
            </div>
            <div className="grid2">
              <label className="fl">
                Offer price ৳
                <input
                  className="inp num"
                  inputMode="numeric"
                  placeholder={String(product?.price ?? '')}
                  disabled={d.showBundles}
                  value={d.offerPrice}
                  onChange={(e) => set('offerPrice', e.target.value.replace(/\D/g, ''))}
                />
              </label>
              <label className="fl">
                Regular price ৳
                <input
                  className="inp num"
                  inputMode="numeric"
                  disabled={d.showBundles}
                  value={d.regularPrice}
                  onChange={(e) => set('regularPrice', e.target.value.replace(/\D/g, ''))}
                />
              </label>
            </div>
            <label className="tg">
              <input
                type="checkbox"
                checked={d.showBundles}
                onChange={(e) => set('showBundles', e.target.checked)}
              />
              <span></span>
              Show the product&apos;s bundle offers (Bundle &amp; Save) instead of one price
            </label>
            {d.showBundles && !product?.bundles.length ? (
              <p className="small muted" style={{ margin: '-6px 0 0' }}>
                This product has no bundle offers yet: add them on the product (Bundle offers).
              </p>
            ) : null}
            <div className="dr-prev" style={{ margin: 0 }}>
              <Icon name="truck" />
              <span>
                {pageOffers.length ? (
                  <>
                    Delivery on this page:{' '}
                    <b>
                      {pageOffers.map((o) => offerValue(o) + (o.live ? '' : ' (off)')).join(', ')}
                    </b>
                  </>
                ) : (
                  `Normal delivery charge ${tk(fees.inside)} / ${tk(fees.outside)}`
                )}{' '}
                · <Link href="/admin/coupons/delivery">Delivery offers</Link>
              </span>
            </div>
            <label className="fl">
              Offer line
              <input
                className="inp"
                maxLength={160}
                placeholder="e.g. Free delivery today only"
                value={d.offerText}
                onChange={(e) => set('offerText', e.target.value)}
              />
            </label>
            <label className="fl">
              Upsell product on the order form
              <select
                className="inp"
                value={d.upsellProductId}
                onChange={(e) => set('upsellProductId', e.target.value)}
              >
                <option value="">None</option>
                {products
                  .filter((p) => p.isActive && p.id !== d.productId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {tk(p.price)}
                    </option>
                  ))}
              </select>
            </label>
            <label className="fl">
              Benefits (one per line)
              <textarea
                className="inp"
                rows={3}
                placeholder="Why should they buy?"
                value={d.benefits}
                onChange={(e) => set('benefits', e.target.value)}
              />
            </label>
            <label className="fl">
              FAQ (question | answer, one per line)
              <textarea
                className="inp"
                rows={3}
                placeholder="Is COD available? | Yes, all over Bangladesh."
                value={d.faq}
                onChange={(e) => set('faq', e.target.value)}
              />
            </label>
            <label className="fl">
              Product video link
              <input
                className="inp"
                maxLength={300}
                placeholder="YouTube or Facebook video link"
                value={d.videoUrl}
                onChange={(e) => set('videoUrl', e.target.value)}
              />
            </label>
            <div className="toggles">
              {(
                [
                  ['showCountdown', 'Countdown timer'],
                  ['showReviews', 'Customer reviews section'],
                  ['showWhatsapp', 'WhatsApp order button'],
                ] as const
              ).map(([k, l]) => (
                <label key={k} className="tg">
                  <input
                    type="checkbox"
                    checked={d[k]}
                    onChange={(e) => set(k, e.target.checked)}
                  />
                  <span></span>
                  {l}
                </label>
              ))}
            </div>
            <label className="fl">
              Status
              <select
                className="inp"
                value={d.status}
                onChange={(e) => set('status', e.target.value as LandingStatus)}
              >
                <option value="live">Live</option>
                <option value="draft">Draft</option>
                <option value="paused">Paused</option>
              </select>
            </label>
            <details className="panel">
              <summary className="small" style={{ fontWeight: 700, cursor: 'pointer' }}>
                More options: page title, sub-headline, button text, picture, SEO
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
                <label className="fl">
                  Page title (browser tab, admin list)
                  <input
                    className="inp"
                    maxLength={120}
                    placeholder={d.headline}
                    value={d.title}
                    onChange={(e) => set('title', e.target.value)}
                  />
                </label>
                <label className="fl">
                  Sub-headline
                  <input
                    className="inp"
                    maxLength={400}
                    value={d.subheadline}
                    onChange={(e) => set('subheadline', e.target.value)}
                  />
                </label>
                <label className="fl">
                  Order button text
                  <input
                    className="inp"
                    maxLength={60}
                    value={d.ctaText}
                    onChange={(e) => set('ctaText', e.target.value)}
                  />
                </label>
                <label className="fl">
                  Big picture at the top (else the product photo)
                  <input
                    className="inp"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setHero(e.target.files?.[0] ?? null)}
                  />
                </label>
                {page?.heroImage && !hero ? (
                  <label className="row small">
                    <input
                      type="checkbox"
                      checked={removeHero}
                      onChange={(e) => setRemoveHero(e.target.checked)}
                    />
                    Remove the current picture
                  </label>
                ) : null}
                <label className="fl">
                  Search engine description
                  <textarea
                    className="inp"
                    rows={2}
                    maxLength={320}
                    value={d.metaDescription}
                    onChange={(e) => set('metaDescription', e.target.value)}
                  />
                </label>
                <p className="small muted" style={{ margin: 0 }}>
                  At most {LANDING_LIMITS.highlights} benefits and {LANDING_LIMITS.faqs} FAQs.
                </p>
              </div>
            </details>
          </div>

          <div>
            <div className="small muted" style={{ marginBottom: 6, fontWeight: 700 }}>
              Phone preview
            </div>
            <div className="phone-frame">
              <div className="pf-bar">{store}</div>
              <div className="pf-hero" style={{ ['--c' as string]: 'var(--brand)' }}>
                {page?.heroImage && !removeHero && !hero ? (
                  <img src={page.heroImage} alt="" />
                ) : product?.image ? (
                  <img src={product.image} alt="" />
                ) : null}
              </div>
              <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <b style={{ fontFamily: 'var(--font-display)', fontSize: 17, lineHeight: 1.2 }}>
                  {d.headline || 'Your headline here'}
                </b>
                {d.showBundles && product?.bundles.length ? (
                  <div className="pf-bund">
                    <div className="pf-bh">
                      <span>Bundle &amp; Save</span>
                    </div>
                    {product.bundles.map((b, k) => {
                      const show = bundleDisplay(product.price, b);
                      const on =
                        b.isDefault || (!product.bundles.some((x) => x.isDefault) && k === 0);
                      return (
                        <div key={b.quantity} className={`bp sm ${on ? 'on' : ''}`}>
                          {b.badge ? <span className="bp-badge">{b.badge}</span> : null}
                          <span className="bp-r"></span>
                          <div className="bp-l">
                            <div>
                              <b>{b.title}</b>
                              {show.savePercent ? (
                                <span className="bp-save">Save {show.savePercent}%</span>
                              ) : null}
                            </div>
                            {b.perPieceText ? <small>{b.perPieceText}</small> : null}
                          </div>
                          <div className="bp-p">
                            {show.compareAt && show.compareAt > show.total ? (
                              <s>{tk(show.compareAt)}</s>
                            ) : null}
                            <b>{tk(show.total)}</b>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="row">
                    <b
                      style={{
                        color: 'var(--brand)',
                        fontSize: 20,
                        fontFamily: 'var(--font-display)',
                      }}
                    >
                      {tk(price)}
                    </b>
                    {was > price ? (
                      <>
                        <s className="muted">{tk(was)}</s>
                        <span className="tag" style={{ background: 'var(--brand)', color: '#fff' }}>
                          −{Math.round((1 - price / was) * 100)}%
                        </span>
                      </>
                    ) : null}
                  </div>
                )}
                {d.offerText ? (
                  <div
                    className="small"
                    style={{
                      background: 'var(--warn-soft)',
                      color: 'var(--warn)',
                      padding: '6px 8px',
                      borderRadius: 8,
                      fontWeight: 700,
                    }}
                  >
                    🎁 {d.offerText}
                  </div>
                ) : null}
                {d.videoUrl ? (
                  <div className="pf-video">
                    <Icon name="globe" /> Product video
                  </div>
                ) : null}
                {benefits.length ? (
                  <ul className="pf-ben">
                    {benefits.map((x, i) => (
                      <li key={i}>
                        <Icon name="check" />
                        {x}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {d.showCountdown ? (
                  <div className="pf-count">
                    <span>05</span>:<span>42</span>:<span>18</span>
                    <small>Offer ends</small>
                  </div>
                ) : null}
                <div className="pf-form">
                  <div>Your name</div>
                  <div>Mobile number</div>
                  <div>Full address</div>
                  {upsell ? (
                    <label className="small">
                      <input type="checkbox" checked disabled /> Add {upsell.name} +
                      {tk(upsell.price)}
                    </label>
                  ) : null}
                  <button type="button">
                    {d.ctaText || 'অর্ডার কনফার্ম করুন'} · Cash on delivery
                  </button>
                </div>
                {d.showWhatsapp ? (
                  <div
                    className="small"
                    style={{ textAlign: 'center', color: 'var(--wa)', fontWeight: 700 }}
                  >
                    <Icon name="wa" /> WhatsApp-এ অর্ডার করুন
                  </div>
                ) : null}
                {d.showReviews ? <div className="small muted">★★★★★ Customer reviews</div> : null}
                {faqs.length ? (
                  <div className="pf-faq">
                    {faqs.map((x, i) => {
                      const [q, ...a] = x.split('|');
                      return (
                        <div key={i}>
                          <b>{q!.trim()}</b>
                          <span>{a.join('|').trim()}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </Modal>
      {deleting && page ? (
        <ConfirmModal
          title={`Delete “${page.headline}”?`}
          text={`/lp/${page.slug} stops working. Orders placed on it are kept.`}
          confirm="Delete"
          danger
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            const r = await removeLanding(page.id);
            if (!r.ok) {
              setDeleting(false);
              return toast(r.error);
            }
            onSaved('Landing page deleted');
          }}
        />
      ) : null}
    </>
  );
}
