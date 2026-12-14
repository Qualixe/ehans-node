'use client';

import {
  DEFAULT_POST_OFFER_BADGE,
  POST_OFFER_BADGE_MAX,
  POST_OFFER_PERCENT_BOUNDS,
  type PostOfferSettings,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { savePostOffer } from '@/app/admin/(panel)/coupons/thank-you/actions';
import { ToastProvider, useToast } from '../panel/panel-ui';

export function ThankYouOfferScreen(props: { settings: PostOfferSettings; manage: boolean }) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

function Screen({ settings, manage }: { settings: PostOfferSettings; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  // the product is always picked automatically, so a product chosen earlier is cleared on save
  const [f, setF] = useState({ ...settings, productId: null });
  const [percentText, setPercentText] = useState(settings.percent ? String(settings.percent) : '');
  const [pending, start] = useTransition();
  // empty = 0 = no extra discount: the thank-you page shows the product's own Bundle & Save or
  // compare-at saving
  const percent = percentText.trim() ? Number(percentText) : 0;
  const percentOk =
    percent === 0 ||
    (Number.isInteger(percent) &&
      percent >= POST_OFFER_PERCENT_BOUNDS.min &&
      percent <= POST_OFFER_PERCENT_BOUNDS.max);
  const changed =
    JSON.stringify({ ...f, percent: percentOk ? percent : f.percent }) !== JSON.stringify(settings);

  const save = () => {
    if (!percentOk) {
      toast(
        `The discount must be ${POST_OFFER_PERCENT_BOUNDS.min}–${POST_OFFER_PERCENT_BOUNDS.max}%, or empty.`,
      );
      return;
    }
    start(async () => {
      const r = await savePostOffer({ ...f, percent });
      if (!r.ok) return toast(r.error);
      setF({ ...r.saved, productId: null });
      setPercentText(r.saved.percent ? String(r.saved.percent) : '');
      toast('Thank-you offer saved');
      router.refresh();
    });
  };

  return (
    <div className="card" style={{ padding: 20, marginTop: 14 }}>
      {/* on/off, top right */}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <label className="tg" title="Show the offer" style={{ margin: 0 }}>
          <input
            type="checkbox"
            aria-label="Show the offer"
            checked={f.enabled}
            disabled={!manage || pending}
            onChange={(e) => setF({ ...f, enabled: e.target.checked })}
          />
          <span></span>
        </label>
      </div>

      <fieldset
        disabled={!manage || pending || !f.enabled}
        style={{
          border: 0,
          padding: 0,
          margin: '8px 0 0',
          opacity: f.enabled ? 1 : 0.55,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
          gap: 14,
        }}
      >
        <label className="fl">
          Discount %
          <input
            className="inp num"
            inputMode="numeric"
            placeholder="Empty = the product's own saving (bundle / variant)"
            value={percentText}
            onChange={(e) => setPercentText(e.target.value.replace(/\D/g, '').slice(0, 2))}
          />
        </label>

        <label className="fl">
          Badge text
          <input
            className="inp"
            maxLength={POST_OFFER_BADGE_MAX}
            placeholder={DEFAULT_POST_OFFER_BADGE}
            value={f.badge}
            onChange={(e) => setF({ ...f, badge: e.target.value })}
          />
        </label>
      </fieldset>

      {manage ? (
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button
            type="button"
            className="btn primary"
            disabled={pending || !changed}
            onClick={save}
          >
            {pending ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
