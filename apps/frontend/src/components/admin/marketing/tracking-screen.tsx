'use client';

import type { MetaCapiView, TrackingSettings } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveMetaCapi, saveTracking } from '@/app/admin/(panel)/settings/tracking/actions';
import { Icon, type DemoIconName } from '../demo-icon';
import { ToastProvider, useToast } from '../panel/panel-ui';

type Ids = Record<keyof TrackingSettings, string>;

const EVENTS: [string, string][] = [
  ['PageView', 'Every page'],
  ['ViewContent', 'Product page opened'],
  ['AddToCart', 'Add to cart / Buy it with'],
  ['InitiateCheckout', 'Checkout, Buy now popup or landing page form'],
  ['Purchase', 'Order placed (online payments once paid)'],
];

export function TrackingScreen(props: {
  settings: TrackingSettings;
  capi: MetaCapiView;
  readOnly: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Card head with logo, title and status (demo ihead). */
function Head({
  icon,
  color,
  title,
  sub,
  on,
  status,
}: {
  icon: DemoIconName;
  color: string;
  title: string;
  sub: string;
  on: boolean;
  status?: string;
}) {
  return (
    <div className="ic-h">
      <span className="ic-logo" style={{ '--lc': color } as React.CSSProperties}>
        <Icon name={icon} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b>{title}</b>
        <div className="small muted">{sub}</div>
      </div>
      <span className={`pill ${on ? 't-confirmed' : 't-returned'}`} style={{ fontSize: 11 }}>
        <span className="dot"></span>
        {status ?? (on ? 'Connected' : 'Not set')}
      </span>
    </div>
  );
}

/** Marketing → Tracking & pixels (client's final demo mkTrack), only what the store really sends. */
function Screen({
  settings,
  capi,
  readOnly,
}: {
  settings: TrackingSettings;
  capi: MetaCapiView;
  readOnly: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [v, setV] = useState<Ids>({
    facebookPixelId: settings.facebookPixelId ?? '',
    googleTagId: settings.googleTagId ?? '',
    tiktokPixelId: settings.tiktokPixelId ?? '',
    gtmId: settings.gtmId ?? '',
    clarityId: settings.clarityId ?? '',
  });
  const [capiOn, setCapiOn] = useState(capi.enabled);
  const [token, setToken] = useState('');
  const [testCode, setTestCode] = useState(capi.testCode);

  const field = (k: keyof TrackingSettings, label: string, placeholder: string, hint?: string) => (
    <label className="fl">
      <span>
        {label}
        {hint ? <small className="muted"> {hint}</small> : null}
      </span>
      <input
        className="inp mono"
        maxLength={30}
        autoComplete="off"
        spellCheck={false}
        disabled={readOnly || pending}
        placeholder={placeholder}
        value={v[k]}
        onChange={(e) => setV({ ...v, [k]: e.target.value })}
      />
    </label>
  );

  const save = () => {
    setError(null);
    start(async () => {
      const t = await saveTracking({
        facebookPixelId: v.facebookPixelId.trim() || null,
        googleTagId: v.googleTagId.trim() || null,
        tiktokPixelId: v.tiktokPixelId.trim() || null,
        gtmId: v.gtmId.trim() || null,
        clarityId: v.clarityId.trim() || null,
      });
      if (!t.ok) return setError(t.error);
      const c = await saveMetaCapi({
        enabled: capiOn,
        token: token.trim() || null,
        testCode: testCode.trim(),
      });
      if (!c.ok) return setError(c.error);
      setToken('');
      setCapiOn(c.data.enabled);
      toast(
        capiOn && !c.data.enabled
          ? 'Saved. The Conversions API stays off until an access token is added.'
          : 'Tracking saved',
      );
      router.refresh();
    });
  };

  const fb = !!settings.facebookPixelId;
  return (
    <>
      {error ? (
        <div
          className="cust-hint"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)', marginBottom: 12 }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="mk-grid">
        <div className="mk-col">
          <div className="card mk-card">
            <Head
              icon="fb"
              color="#1877F2"
              title="Meta (Facebook) Pixel & Conversions API"
              sub="Browser pixel plus server-side events for better ad results"
              on={fb}
              status={fb ? (capi.enabled ? 'Pixel + CAPI' : 'Pixel only') : undefined}
            />
            <div className="grid2">
              {field('facebookPixelId', 'Pixel ID', 'e.g. 1234567890123456')}
              <label className="fl">
                <span>
                  Test event code <small className="muted">optional</small>
                </span>
                <input
                  className="inp mono"
                  maxLength={20}
                  disabled={readOnly || pending}
                  placeholder="e.g. TEST12345"
                  value={testCode}
                  onChange={(e) => setTestCode(e.target.value.toUpperCase())}
                />
              </label>
            </div>
            <label className="fl">
              <span>
                Conversions API access token
                {capi.tokenHint ? <span className="pill t-confirmed">{capi.tokenHint}</span> : null}
              </span>
              <input
                className="inp mono"
                type="password"
                autoComplete="off"
                maxLength={500}
                disabled={readOnly || pending}
                placeholder={capi.tokenHint ? 'Leave empty to keep the saved token' : 'e.g. EAAG…'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
            <div className="tg-list">
              <label className="tg-row">
                <div>
                  <b>Server-side tracking (CAPI)</b>
                  <div className="small muted">
                    Sends each Purchase from the server too, so ad blockers and iPhone limits lose
                    fewer sales
                  </div>
                </div>
                <span className="tg">
                  <input
                    type="checkbox"
                    checked={capiOn}
                    disabled={readOnly || pending}
                    onChange={(e) => setCapiOn(e.target.checked)}
                  />
                  <span></span>
                </span>
              </label>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Browser and server use the same event ID (the order number), so one sale is counted
              once. A purchase is counted when the order is placed; online payments when paid.
            </p>
            <div className="row" style={{ gap: 8 }}>
              <a
                className="small"
                href="https://business.facebook.com/events_manager"
                target="_blank"
                rel="noopener"
              >
                Open Events Manager
              </a>
            </div>
          </div>
          <div className="card mk-card">
            <Head
              icon="tiktok"
              color="#111"
              title="TikTok Pixel"
              sub="Track orders from TikTok ads (browser pixel)"
              on={!!settings.tiktokPixelId}
            />
            {field('tiktokPixelId', 'Pixel ID', 'e.g. C1A2B3C4D5E6F7G8H9')}
          </div>
          <div className="card mk-card">
            <h3>Events sent</h3>
            <p className="small muted">To every pixel above that is set.</p>
            <div>
              {EVENTS.map(([name, when]) => (
                <div className="ev" key={name}>
                  <b style={{ minWidth: 130 }}>{name}</b>
                  <span className="muted">{when}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mk-col">
          <div className="card mk-card">
            <Head
              icon="google"
              color="#4285F4"
              title="Google Tag Manager"
              sub="One container for all Google and other tags"
              on={!!settings.gtmId}
            />
            {field('gtmId', 'Container ID', 'e.g. GTM-ABC1234')}
          </div>
          <div className="card mk-card">
            <Head
              icon="pulse"
              color="#E37400"
              title="Google Analytics 4 / Google Ads"
              sub="Visitors, sources and sales"
              on={!!settings.googleTagId}
            />
            {field(
              'googleTagId',
              'Measurement or conversion ID',
              'e.g. G-XXXXXXXXXX or AW-123456789',
            )}
          </div>
          <div className="card mk-card">
            <Head
              icon="search"
              color="#0078D4"
              title="Microsoft Clarity"
              sub="Free screen recordings and heatmaps of visitors"
              on={!!settings.clarityId}
            />
            {field('clarityId', 'Project ID', 'e.g. k8x2abcd9q')}
          </div>
          {readOnly ? null : (
            <button
              type="button"
              className="btn primary"
              style={{ alignSelf: 'flex-start' }}
              disabled={pending}
              onClick={save}
            >
              <Icon name="check" />
              {pending ? 'Saving…' : 'Save tracking'}
            </button>
          )}
          <p className="small muted" style={{ margin: 0 }}>
            Leave a field empty to turn that tool off. The storefront loads the new settings on the
            next visit.
          </p>
        </div>
      </div>
    </>
  );
}
