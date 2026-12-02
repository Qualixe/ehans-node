'use client';

import type { SeoSettings } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveSeo } from '@/app/admin/(panel)/marketing/seo/actions';
import { Icon } from '../demo-icon';
import { ToastProvider, useToast } from '../panel/panel-ui';

export function SeoScreen(props: {
  seo: SeoSettings;
  site: string;
  storeName: string;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Marketing → SEO (client's final demo mkSeo). */
function Screen({
  seo,
  site,
  storeName,
  manage,
}: {
  seo: SeoSettings;
  site: string;
  storeName: string;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [f, setF] = useState<SeoSettings>(seo);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const set = <K extends keyof SeoSettings>(k: K, v: SeoSettings[K]) =>
    setF((x) => ({ ...x, [k]: v }));
  const host = site.replace(/\/+$/, '');
  const tl = (f.title || storeName).length;
  const dl = f.description.length;
  const checks: [string, boolean][] = [
    ['Site title (30–60 letters)', tl >= 30 && tl <= 60],
    ['Meta description (120–160 letters)', dl >= 120 && dl <= 160],
    ['Google Search Console verified', !!f.googleVerification],
    ['Sitemap (always on)', true],
    ['Share image for Facebook / WhatsApp', !!f.shareImage],
    ['Product rich results (price, stock)', f.schemaProduct],
    ['Bing verified', !!f.bingVerification],
  ];
  const score = Math.round((checks.filter((c) => c[1]).length / checks.length) * 100);

  const save = (next: SeoSettings = f) => {
    setError(null);
    start(async () => {
      const r = await saveSeo(next);
      if (!r.ok) return setError(r.error);
      setF(r.data);
      toast('SEO saved');
      router.refresh();
    });
  };
  const count = (n: number, lo: number, hi: number) => (
    <small style={{ color: n > hi ? 'var(--bad)' : n >= lo ? 'var(--ok)' : 'var(--muted)' }}>
      {n}/{hi}
    </small>
  );
  const toggle = (
    k: 'schemaOrganization' | 'schemaProduct' | 'schemaBreadcrumb',
    l: string,
    d: string,
  ) => (
    <label className="tg-row">
      <div>
        <b>{l}</b>
        <div className="small muted">{d}</div>
      </div>
      <span className="tg">
        <input
          type="checkbox"
          checked={f[k]}
          disabled={!manage}
          onChange={(e) => set(k, e.target.checked)}
        />
        <span></span>
      </span>
    </label>
  );

  return (
    <>
      {error ? (
        <div
          className="cust-hint"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)', marginBottom: 12 }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="mk-grid">
        <div className="mk-col">
          <div className="card mk-card">
            <h3>Home page in Google</h3>
            <p className="small muted">What people see when they search for your shop.</p>
            <label className="fl">
              <span>Site title {count(f.title.length, 30, 60)}</span>
              <input
                className="inp"
                maxLength={70}
                disabled={!manage}
                value={f.title}
                placeholder={`e.g. ${storeName} | Online shopping in Bangladesh`}
                onChange={(e) => set('title', e.target.value)}
              />
            </label>
            <label className="fl">
              <span>Meta description {count(dl, 120, 160)}</span>
              <textarea
                className="inp"
                rows={3}
                maxLength={160}
                disabled={!manage}
                value={f.description}
                placeholder="e.g. Kitchen, home and beauty products with cash on delivery all over Bangladesh."
                onChange={(e) => set('description', e.target.value)}
              />
            </label>
            <label className="fl">
              <span>
                Main keywords <small className="muted">comma separated</small>
              </span>
              <input
                className="inp"
                maxLength={300}
                disabled={!manage}
                value={f.keywords}
                placeholder="e.g. online shopping bd, cash on delivery"
                onChange={(e) => set('keywords', e.target.value)}
              />
            </label>
            <div className="gprev">
              <span className="gp-u">{host.replace(/^https?:\/\//, '')}</span>
              <span className="gp-t">{f.title || storeName}</span>
              <span className="gp-d">
                {(f.description || 'Your meta description shows here.').slice(0, 160)}
              </span>
            </div>
          </div>
          <div className="card mk-card">
            <h3>Search engine verification</h3>
            <p className="small muted">
              Paste only the code from the meta tag, e.g. <code>content=&quot;abc123…&quot;</code>.
            </p>
            <label className="fl">
              Google Search Console
              <input
                className="inp mono"
                maxLength={100}
                disabled={!manage}
                value={f.googleVerification}
                placeholder="e.g. a1B2c3D4e5…"
                onChange={(e) => set('googleVerification', e.target.value.trim())}
              />
            </label>
            <label className="fl">
              Bing Webmaster Tools
              <input
                className="inp mono"
                maxLength={100}
                disabled={!manage}
                value={f.bingVerification}
                placeholder="e.g. 1A2B3C4D5E6F…"
                onChange={(e) => set('bingVerification', e.target.value.trim())}
              />
            </label>
            <div className="mk-links">
              <a href="https://search.google.com/search-console" target="_blank" rel="noopener">
                <Icon name="globe" />
                Open Search Console
              </a>
              <a href="https://www.bing.com/webmasters" target="_blank" rel="noopener">
                <Icon name="globe" />
                Open Bing Webmaster
              </a>
            </div>
          </div>
          <div className="card mk-card">
            <h3>Social share preview</h3>
            <p className="small muted">
              Picture shown when a link is shared on Facebook, Messenger or WhatsApp.
            </p>
            <label className="fl">
              Share image link
              <input
                className="inp mono"
                maxLength={500}
                disabled={!manage}
                value={f.shareImage}
                placeholder="https://… (1200 × 630)"
                onChange={(e) => set('shareImage', e.target.value.trim())}
              />
            </label>
          </div>
          <div className="card mk-card">
            <h3>Redirects (301)</h3>
            <p className="small muted">
              Send old links to new pages so Google and customers don&apos;t hit a dead page.
            </p>
            <div className="rd-list">
              {f.redirects.length ? (
                f.redirects.map((r, k) => (
                  <div className="rd-r" key={r.from}>
                    <code>{r.from}</code>
                    <Icon name="undo" />
                    <code>{r.to}</code>
                    {manage ? (
                      <button
                        type="button"
                        className="ibtn sm red"
                        aria-label="Remove"
                        disabled={pending}
                        onClick={() =>
                          save({ ...f, redirects: f.redirects.filter((_, i) => i !== k) })
                        }
                      >
                        <Icon name="trash" />
                      </button>
                    ) : null}
                  </div>
                ))
              ) : (
                <span className="small muted">No redirects yet.</span>
              )}
            </div>
            {manage ? (
              <div className="rd-add">
                <input
                  className="inp mono"
                  placeholder="/old-page"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <input
                  className="inp mono"
                  placeholder="/products/new-page"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={pending}
                  onClick={() => {
                    const a = from.trim();
                    const b = to.trim();
                    if (!a.startsWith('/') || !b)
                      return setError(
                        'The old link must start with / and the new link can’t be empty.',
                      );
                    save({
                      ...f,
                      redirects: [...f.redirects.filter((r) => r.from !== a), { from: a, to: b }],
                    });
                    setFrom('');
                    setTo('');
                  }}
                >
                  <Icon name="plus" />
                  Add
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <div className="mk-col">
          <div className="card mk-card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3>SEO health</h3>
              <span className={`seo-score ${score >= 80 ? 'ok' : score >= 50 ? 'mid' : 'bad'}`}>
                {score}%
              </span>
            </div>
            <div className="chk">
              {checks.map(([l, ok]) => (
                <div key={l} className={ok ? 'ok' : ''}>
                  <Icon name={ok ? 'check' : 'x'} />
                  {l}
                </div>
              ))}
            </div>
          </div>
          <div className="card mk-card">
            <h3>Sitemap &amp; robots</h3>
            <p className="small muted">
              The sitemap updates itself when you add products and pages. Cart, checkout, account
              and order pages are hidden from Google in robots.txt.
            </p>
            <div className="copy-row">
              <code>{host}/sitemap.xml</code>
              <a className="btn sm" href={`${host}/sitemap.xml`} target="_blank" rel="noopener">
                <Icon name="globe" />
                Open
              </a>
            </div>
            <div className="copy-row">
              <code>{host}/robots.txt</code>
              <a className="btn sm" href={`${host}/robots.txt`} target="_blank" rel="noopener">
                <Icon name="globe" />
                Open
              </a>
            </div>
          </div>
          <div className="card mk-card">
            <h3>Rich results (structured data)</h3>
            <p className="small muted">Extra details Google can show, like price and stock.</p>
            <div className="tg-list">
              {toggle(
                'schemaOrganization',
                'Shop name, logo and phone',
                'Organization, on the home page',
              )}
              {toggle(
                'schemaProduct',
                'Product price, stock and rating',
                'Product, on every product page',
              )}
              {toggle('schemaBreadcrumb', 'Page path', 'Breadcrumb, on every product page')}
            </div>
          </div>
          {manage ? (
            <button
              type="button"
              className="btn primary"
              style={{ alignSelf: 'flex-start' }}
              disabled={pending}
              onClick={() => save()}
            >
              <Icon name="check" />
              {pending ? 'Saving…' : 'Save SEO'}
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
