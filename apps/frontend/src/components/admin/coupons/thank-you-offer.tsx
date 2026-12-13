'use client';

import {
  DEFAULT_POST_OFFER_BADGE,
  type LandingProductChoice,
  POST_OFFER_BADGE_MAX,
  POST_OFFER_PERCENT_BOUNDS,
  type PostOfferSettings,
  postOfferBadge,
  postOfferPackPrice,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { savePostOffer } from '@/app/admin/(panel)/coupons/thank-you/actions';
import { tk, ToastProvider, useToast } from '../panel/panel-ui';

export function ThankYouOfferScreen(props: {
  settings: PostOfferSettings;
  products: LandingProductChoice[];
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

function Screen({
  settings,
  products,
  manage,
}: {
  settings: PostOfferSettings;
  products: LandingProductChoice[];
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState(settings);
  const [percentText, setPercentText] = useState(String(settings.percent));
  const [q, setQ] = useState('');
  const [pending, start] = useTransition();
  const shop = products.filter((p) => p.isActive);
  const chosen = products.find((p) => p.id === f.productId) ?? null;
  const shown = shop
    .filter((p) => p.id !== f.productId)
    .filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 60);
  const percent = Number(percentText);
  const percentOk =
    Number.isInteger(percent) &&
    percent >= POST_OFFER_PERCENT_BOUNDS.min &&
    percent <= POST_OFFER_PERCENT_BOUNDS.max;
  const changed =
    JSON.stringify({ ...f, percent: percentOk ? percent : f.percent }) !== JSON.stringify(settings);
  // an example from the chosen product (else the first one) so the percent means something
  const example = chosen ?? shop[0] ?? null;

  const save = () => {
    if (!percentOk) {
      toast(
        `The discount must be ${POST_OFFER_PERCENT_BOUNDS.min}–${POST_OFFER_PERCENT_BOUNDS.max}%.`,
      );
      return;
    }
    start(async () => {
      const r = await savePostOffer({ ...f, percent });
      if (!r.ok) return toast(r.error);
      setF(r.saved);
      setPercentText(String(r.saved.percent));
      toast('Thank-you offer saved');
      router.refresh();
    });
  };

  return (
    <div className="card" style={{ maxWidth: 860, padding: 20, marginTop: 14 }}>
      <p className="small muted" style={{ marginTop: 0 }}>
        After a cash-on-delivery order, the thank-you page offers one more product at a discount for
        the same parcel (no extra delivery charge). The customer can pick its option (colour, size…)
        and a Bundle &amp; Save pack, and can take it back out until the order is confirmed.
      </p>

      <label className="tg" style={{ margin: '14px 0' }}>
        <input
          type="checkbox"
          checked={f.enabled}
          disabled={!manage || pending}
          onChange={(e) => setF({ ...f, enabled: e.target.checked })}
        />
        <span></span>
        Show the offer on the thank-you page
      </label>

      <fieldset
        disabled={!manage || pending || !f.enabled}
        style={{ border: 0, padding: 0, margin: 0, opacity: f.enabled ? 1 : 0.55 }}
      >
        <label className="fl" style={{ maxWidth: 260 }}>
          Discount (% off the regular price)
          <input
            className="inp num"
            inputMode="numeric"
            value={percentText}
            onChange={(e) => setPercentText(e.target.value.replace(/\D/g, '').slice(0, 2))}
          />
          <small className="muted">
            {POST_OFFER_PERCENT_BOUNDS.min}–{POST_OFFER_PERCENT_BOUNDS.max}%, rounded to 10 taka.
            {example && percentOk
              ? ` e.g. ${example.name}: ${tk(example.price)} → ${tk(postOfferPackPrice(example.price, null, percent).total)}`
              : ''}
          </small>
        </label>

        <label className="fl" style={{ maxWidth: 420, marginTop: 14 }}>
          Badge text
          <input
            className="inp"
            maxLength={POST_OFFER_BADGE_MAX}
            placeholder={DEFAULT_POST_OFFER_BADGE}
            value={f.badge}
            onChange={(e) => setF({ ...f, badge: e.target.value })}
          />
          <small className="muted">
            Shown above the product name. {'{percent}'} = the discount. Empty = the default.
            {` Preview: ${postOfferBadge(f.badge, percentOk ? percent : f.percent)}`}
          </small>
        </label>

        <label className="tg" style={{ margin: '14px 0' }}>
          <input
            type="checkbox"
            checked={f.packs}
            onChange={(e) => setF({ ...f, packs: e.target.checked })}
          />
          <span></span>
          Let the customer take a pack (the product&rsquo;s Bundle &amp; Save offers, at the bundle
          price less the same %)
        </label>

        <div className="fl">
          <span>Which product</span>
          <div className="dr-list" style={{ maxHeight: 340 }}>
            <label className={`dr-pick ${f.productId === null ? 'on' : ''}`}>
              <input
                type="radio"
                name="post-offer-product"
                checked={f.productId === null}
                onChange={() => setF({ ...f, productId: null })}
              />
              <span className="ell" style={{ flex: 1 }}>
                <b>Automatic</b>{' '}
                <small className="muted">
                  · the Checkout offer of the ordered products, else a cross-sell, else a best
                  seller
                </small>
              </span>
            </label>
            {chosen ? (
              <label className="dr-pick on">
                <input type="radio" name="post-offer-product" checked readOnly />
                <span className="thumb" style={{ width: 28, height: 28, overflow: 'hidden' }}>
                  {chosen.image ? <img className="pi-photo" src={chosen.image} alt="" /> : null}
                </span>
                <span className="ell" style={{ flex: 1 }}>
                  <b>{chosen.name}</b>
                  {chosen.isActive
                    ? ' · always offered'
                    : ' (hidden in the shop: Automatic is used)'}
                </span>
                <span className="small muted num">
                  {tk(chosen.price)}
                  {percentOk
                    ? ` → ${tk(postOfferPackPrice(chosen.price, null, percent).total)}`
                    : ''}
                </span>
              </label>
            ) : null}
          </div>
          <input
            className="inp"
            placeholder="Search products to always offer one"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ marginTop: 8 }}
          />
          <div className="dr-list" style={{ maxHeight: 340 }}>
            {shown.map((p) => (
              <label className={`dr-pick ${f.productId === p.id ? 'on' : ''}`} key={p.id}>
                <input
                  type="radio"
                  name="post-offer-product"
                  checked={f.productId === p.id}
                  onChange={() => setF({ ...f, productId: p.id })}
                />
                <span className="thumb" style={{ width: 28, height: 28, overflow: 'hidden' }}>
                  {p.image ? <img className="pi-photo" src={p.image} alt="" /> : null}
                </span>
                <span className="ell" style={{ flex: 1 }}>
                  {p.name}
                </span>
                <span className="small muted num">
                  {tk(p.price)}
                  {percentOk ? ` → ${tk(postOfferPackPrice(p.price, null, percent).total)}` : ''}
                </span>
              </label>
            ))}
          </div>
          <small className="muted">
            A chosen product is skipped when the customer already ordered it or it is out of stock;
            then the automatic pick is shown.
          </small>
        </div>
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
