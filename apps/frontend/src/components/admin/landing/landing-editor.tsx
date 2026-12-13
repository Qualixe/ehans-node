'use client';

import {
  type AdminLandingPage,
  bundleDisplay,
  LANDING_CHECKOUT_SHORTCODE,
  LANDING_SLUG,
  type LandingProductChoice,
  type LandingStatus,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { removeLanding, saveLanding } from '@/app/admin/(panel)/landing-pages/actions';
import { Icon } from '../demo-icon';
import { ConfirmModal } from '../panel/order-modals';
import { ToastProvider, useToast } from '../panel/panel-ui';
import { ProductPicker } from './product-picker';

type EditorProps = {
  page: AdminLandingPage | null;
  products: LandingProductChoice[];
  /** slugs already used by other pages (a new page's link gets -2, -3, …) */
  takenSlugs: string[];
  manage: boolean;
};

const slugify = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/** Where [checkout] goes, in the preview (the real form needs the live page). */
const PREVIEW_FORM =
  '<div style="margin:16px;padding:28px 16px;border:2px dashed #ff5554;border-radius:14px;text-align:center;font:600 15px system-ui,sans-serif;color:#c93a39;background:#fff5f5">Order form (checkout) shows here</div>';

/** The HTML's <title>, else '' (the page title and headline in the admin list). */
const htmlTitle = (html: string) =>
  (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim();

/** Growth → Landing pages → New / Edit: product + the admin's own HTML page, nothing else. */
export function LandingEditor(props: EditorProps) {
  return (
    <ToastProvider>
      <Editor {...props} />
    </ToastProvider>
  );
}

function Editor({ page, products, takenSlugs, manage }: EditorProps) {
  const toast = useToast();
  const router = useRouter();
  const sellable = products.filter((p) => p.isActive || p.id === page?.productId);
  const [productId, setProductId] = useState(page?.productId || sellable[0]?.id || '');
  const [html, setHtml] = useState(page?.customHtml ?? '');
  const [status, setStatus] = useState<LandingStatus>(page?.status ?? 'draft');
  /** the page address (/lp/<slug>); empty on a new page = made from the product */
  const [slug, setSlug] = useState(page?.slug ?? '');
  /** show each bundle's own text under its package */
  const [showPackText, setShowPackText] = useState(page?.showPackText ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [deleting, setDeleting] = useState(false);
  const product = products.find((p) => p.id === productId);
  const hasShortcode = html.includes(LANDING_CHECKOUT_SHORTCODE);

  /** a free link for a new page: the product's slug, then -2, -3, … */
  const newSlug = () => {
    const base = slugify(product?.slug || product?.name || '') || 'page';
    let slug = base;
    for (let n = 2; takenSlugs.includes(slug); n++) slug = `${base}-${n}`;
    return slug;
  };

  const save = () => {
    if (!product) return toast('Pick the product this page sells');
    if (!html.trim()) return toast('Paste your HTML page');
    if (!hasShortcode) {
      return toast(`Put ${LANDING_CHECKOUT_SHORTCODE} in your HTML where the order form goes`);
    }
    const address = slug.replace(/^-+|-+$/g, '');
    if (address && !LANDING_SLUG.test(address)) {
      return toast('The page address may use small letters, numbers and dashes');
    }
    if (address && takenSlugs.includes(address)) {
      return toast(`/lp/${address} is used by another landing page`);
    }
    const name = (htmlTitle(html) || product.name).slice(0, 120);
    const form = new FormData();
    const fields: Record<string, string> = {
      title: name,
      slug: address || newSlug(),
      productId,
      headline: page?.headline || name,
      subheadline: page?.subheadline ?? '',
      bodyHtml: page?.bodyHtml ?? '',
      highlights: JSON.stringify(page?.highlights ?? []),
      faqs: JSON.stringify(page?.faqs ?? []),
      ctaText: page?.ctaText || 'অর্ডার কনফার্ম করুন',
      metaDescription: page?.metaDescription ?? '',
      status,
      // the [checkout] form sells at the product's own prices and bundles
      offerPrice: '',
      regularPrice: '',
      offerText: page?.offerText ?? '',
      upsellProductId:
        page?.upsellProductId && page.upsellProductId !== productId ? page.upsellProductId : '',
      videoUrl: page?.videoUrl ?? '',
      showCountdown: page?.showCountdown === false ? '0' : '1',
      showReviews: page?.showReviews === false ? '0' : '1',
      showWhatsapp: page?.showWhatsapp === false ? '0' : '1',
      showBundles: '1',
      showPackText: showPackText ? '1' : '0',
      customHtml: html,
    };
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    setError(null);
    start(async () => {
      const r = await saveLanding(page?.id ?? null, form);
      if (!r.ok) return setError(r.error);
      toast(page ? 'Landing page saved' : `Landing page saved · /lp/${r.data.slug}`);
      setSlug(r.data.slug);
      if (page) router.refresh();
      else router.replace(`/admin/landing-pages/${r.data.id}`);
    });
  };

  return (
    <>
      <div className="row" style={{ alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <Link className="btn sm" href="/admin/landing-pages">
          ← Landing pages
        </Link>
        <div className="grow">
          <h2 className="section-title" style={{ margin: 0 }}>
            {page ? 'Edit landing page' : 'New landing page'}
          </h2>
          <div className="small muted">
            {page ? `/lp/${page.slug}` : 'Your own HTML page with the real order form inside'}
          </div>
        </div>
        {page ? (
          <a className="btn sm" href={`/lp/${page.slug}`} target="_blank" rel="noopener">
            <Icon name="globe" />
            View page
          </a>
        ) : null}
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="edit-grid" style={{ gridTemplateColumns: '1fr 330px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="grid2">
              <div className="fl">
                Product (what the order form sells)
                <ProductPicker
                  products={products}
                  value={productId}
                  disabled={!manage}
                  onChange={setProductId}
                />
              </div>
              <label className="fl">
                Status
                <select
                  className="inp"
                  value={status}
                  disabled={!manage}
                  onChange={(e) => setStatus(e.target.value as LandingStatus)}
                >
                  <option value="live">Live</option>
                  <option value="draft">Draft</option>
                  <option value="paused">Paused</option>
                </select>
              </label>
            </div>
            <label className="fl">
              Page address
              <div className="row" style={{ gap: 0, alignItems: 'stretch' }}>
                <span
                  className="small muted"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 10px',
                    border: '1px solid var(--line)',
                    borderRight: 0,
                    borderRadius: '8px 0 0 8px',
                    background: 'var(--soft, #f6f6f7)',
                  }}
                >
                  /lp/
                </span>
                <input
                  className="inp"
                  style={{ borderRadius: '0 8px 8px 0', flex: 1 }}
                  maxLength={80}
                  readOnly={!manage}
                  placeholder={page ? page.slug : newSlug()}
                  value={slug}
                  onChange={(e) =>
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]+/g, '-')
                        .replace(/-{2,}/g, '-')
                        .slice(0, 80),
                    )
                  }
                />
              </div>
              <small className="muted">
                {page && slug && slug !== page.slug
                  ? `Links to /lp/${page.slug} (ads, posts) stop working once you save. Add a redirect in Marketing → SEO if they are in use.`
                  : 'Small letters, numbers and dashes. Empty = made from the product.'}
              </small>
            </label>
            <label className="fl">
              HTML page
              <textarea
                className="inp"
                rows={22}
                spellCheck={false}
                readOnly={!manage}
                style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
                placeholder={`<!doctype html>
<html>…
  <section id="order">${LANDING_CHECKOUT_SHORTCODE}</section>
</html>`}
                value={html}
                onChange={(e) => setHtml(e.target.value)}
              />
            </label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {manage ? (
                <label className="btn sm" style={{ cursor: 'pointer' }}>
                  <Icon name="plus" />
                  Load .html file
                  <input
                    type="file"
                    accept=".html,.htm,text/html"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) setHtml(await f.text());
                    }}
                  />
                </label>
              ) : null}
              <span
                className="small"
                style={{
                  fontWeight: 600,
                  color: !html ? 'var(--muted)' : hasShortcode ? 'var(--ok)' : 'var(--bad)',
                }}
              >
                {!html
                  ? `Write ${LANDING_CHECKOUT_SHORTCODE} where the order form should be`
                  : hasShortcode
                    ? `${LANDING_CHECKOUT_SHORTCODE} found: the order form goes there`
                    : `${LANDING_CHECKOUT_SHORTCODE} missing`}
              </span>
              <span className="small muted">
                {(new Blob([html]).size / 1024 / 1024).toFixed(2)} MB
              </span>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              {LANDING_CHECKOUT_SHORTCODE} becomes the real checkout: the product above, its
              bundles, delivery charge, cash on delivery and bKash / Nagad Send Money. Orders land
              in the order panel tagged with this page. Your page runs in a safe frame, so its own
              scripts can&apos;t reach the shop; remove its old demo order form and script. Your
              buttons can pick a bundle with <code>EhansCheckout.selectPack(2)</code>; the form uses
              your page&apos;s <code>--brand</code> colour.
            </p>
            {product?.bundles.length ? (
              <div className="fl">
                <span>Packages in the order form</span>
                <label className="tg">
                  <input
                    type="checkbox"
                    checked={showPackText}
                    disabled={!manage}
                    onChange={(e) => setShowPackText(e.target.checked)}
                  />
                  <span />
                  Show each bundle&apos;s text under its package
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {[...product.bundles]
                    .sort((a, b) => a.quantity - b.quantity)
                    .map((b) => {
                      const { total } = bundleDisplay(product.price, b);
                      return (
                        <div
                          key={b.quantity}
                          className="row"
                          style={{ gap: 10, alignItems: 'center' }}
                        >
                          {(b.image ?? product.image) ? (
                            <img
                              src={(b.image ?? product.image)!}
                              alt=""
                              width={36}
                              height={36}
                              style={{ borderRadius: 8, objectFit: 'cover', flex: 'none' }}
                            />
                          ) : null}
                          <span className="small ell" style={{ flex: 1 }}>
                            <b>{b.title || `${b.quantity} pcs`}</b>
                            {showPackText && b.perPieceText ? (
                              <span className="muted"> · {b.perPieceText}</span>
                            ) : null}
                            {b.image ? null : <span className="muted"> · picture: automatic</span>}
                          </span>
                          <span className="small">৳{total.toLocaleString('en-US')}</span>
                        </div>
                      );
                    })}
                </div>
                <small className="muted">
                  The text and picture of each package come from the product&apos;s Bundle offers.{' '}
                  <Link href={`/admin/products/${product.id}/edit`} target="_blank">
                    Edit the bundles →
                  </Link>
                </small>
              </div>
            ) : null}
          </div>

          <div style={{ position: 'sticky', top: 80, alignSelf: 'start' }}>
            <div className="small muted" style={{ marginBottom: 6, fontWeight: 700 }}>
              Phone preview
            </div>
            <div className="phone-frame" style={{ height: 620, padding: 0, overflow: 'hidden' }}>
              {html ? (
                <iframe
                  title="Preview"
                  srcDoc={html.replace(LANDING_CHECKOUT_SHORTCODE, PREVIEW_FORM)}
                  // design only: no scripts in the preview
                  sandbox=""
                  style={{ width: '100%', height: '100%', border: 0, background: '#fff' }}
                />
              ) : (
                <div className="small muted" style={{ padding: 20, textAlign: 'center' }}>
                  Your HTML shows here
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {manage ? (
        <div className="save-bar">
          {page ? (
            <button type="button" className="btn danger" onClick={() => setDeleting(true)}>
              <Icon name="trash" />
              Delete
            </button>
          ) : null}
          <span style={{ flex: 1 }}></span>
          {error ? (
            <span className="small" style={{ color: 'var(--bad)', fontWeight: 600, maxWidth: 420 }}>
              {error}
            </span>
          ) : null}
          <Link className="btn" href="/admin/landing-pages">
            Cancel
          </Link>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            {pending ? 'Saving…' : 'Save page'}
          </button>
        </div>
      ) : null}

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
            router.push('/admin/landing-pages');
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
