'use client';

import type { TrackingSettings } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveTracking } from '@/app/admin/(panel)/settings/tracking/actions';
import { Icon } from './demo-icon';
import { ToastProvider, useToast } from './panel/panel-ui';

const FIELDS: {
  name: keyof TrackingSettings;
  title: string;
  placeholder: string;
  hint: string;
}[] = [
  {
    name: 'facebookPixelId',
    title: 'Meta (Facebook & Instagram) Pixel ID',
    placeholder: '123456789012345',
    hint: 'Events Manager → Data sources → your pixel → the number under its name.',
  },
  {
    name: 'googleTagId',
    title: 'Google tag ID',
    placeholder: 'G-ABC123XYZ or AW-123456789',
    hint: 'Google Analytics 4 (G-…) or Google Ads (AW-…), from the tag’s setup page.',
  },
  {
    name: 'tiktokPixelId',
    title: 'TikTok Pixel ID',
    placeholder: 'C1ABCDEF2GHIJKLMN3OP',
    hint: 'TikTok Ads Manager → Tools → Events → your web pixel.',
  },
  {
    name: 'gtmId',
    title: 'Google Tag Manager container',
    placeholder: 'GTM-ABC1234',
    hint: 'One container for all Google and other tags (tagmanager.google.com).',
  },
  {
    name: 'clarityId',
    title: 'Microsoft Clarity project ID',
    placeholder: 'k8x2abcd9q',
    hint: 'Free screen recordings and heatmaps of visitors (clarity.microsoft.com → Settings).',
  },
];

/** Settings → Pixels & tracking (demo settings card). */
export function TrackingForm(props: { settings: TrackingSettings; readOnly: boolean }) {
  return (
    <ToastProvider>
      <Form {...props} />
    </ToastProvider>
  );
}

function Form({ settings, readOnly }: { settings: TrackingSettings; readOnly: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [v, setV] = useState({
    facebookPixelId: settings.facebookPixelId ?? '',
    googleTagId: settings.googleTagId ?? '',
    tiktokPixelId: settings.tiktokPixelId ?? '',
    gtmId: settings.gtmId ?? '',
    clarityId: settings.clarityId ?? '',
  });
  const save = () => {
    setError(null);
    start(async () => {
      const r = await saveTracking({
        facebookPixelId: v.facebookPixelId.trim() || null,
        googleTagId: v.googleTagId.trim() || null,
        tiktokPixelId: v.tiktokPixelId.trim() || null,
        gtmId: v.gtmId.trim() || null,
        clarityId: v.clarityId.trim() || null,
      });
      if (!r.ok) return setError(r.error);
      toast('Pixels saved');
      router.refresh();
    });
  };
  return (
    <div className="card set-card" style={{ alignSelf: 'start' }}>
      <h2 className="section-title">
        <Icon name="pulse" /> Pixels &amp; tags
      </h2>
      {FIELDS.map((f) => (
        <label key={f.name} className="fl">
          <span>
            {f.title}
            <span className={settings[f.name] ? 'pill t-confirmed' : 'pill t-returned'}>
              {settings[f.name] ? 'Connected' : 'Not set'}
            </span>
          </span>
          <input
            className="inp"
            maxLength={30}
            autoComplete="off"
            spellCheck={false}
            disabled={readOnly || pending}
            placeholder={f.placeholder}
            value={v[f.name]}
            onChange={(e) => setV({ ...v, [f.name]: e.target.value })}
          />
          <span className="small muted" style={{ fontWeight: 500 }}>
            {f.hint} Leave empty to turn it off.
          </span>
        </label>
      ))}
      {error ? (
        <div
          className="cust-hint"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
      {readOnly ? null : (
        <button
          type="button"
          className="btn primary"
          style={{ alignSelf: 'flex-start' }}
          disabled={pending}
          onClick={save}
        >
          <Icon name="check" />
          {pending ? 'Saving…' : 'Save pixels'}
        </button>
      )}
    </div>
  );
}
