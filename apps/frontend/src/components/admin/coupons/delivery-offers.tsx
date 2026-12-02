'use client';

import type {
  DeliveryOfferDto,
  DeliveryOfferInput,
  DeliveryOfferTarget,
  DeliveryOfferZone,
  LandingProductChoice,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  deleteDeliveryOffer,
  saveDeliveryOffer,
  setDeliveryOfferActive,
} from '@/app/admin/(panel)/coupons/delivery/actions';
import { Icon } from '../demo-icon';
import { Kpi } from '../panel/ops-pages';
import { Modal, tk, ToastProvider, useToast } from '../panel/panel-ui';

interface PageChoice {
  id: string;
  title: string;
  slug: string;
  status: string;
}

const TARGET_LABEL: Record<DeliveryOfferTarget, string> = {
  products: 'Specific products',
  landing: 'Landing pages',
  all: 'All orders over an amount',
};

function valueText(o: DeliveryOfferInput): string {
  if (o.kind === 'free')
    return o.zone === 'inside'
      ? 'Free delivery inside Dhaka'
      : o.zone === 'outside'
        ? 'Free delivery outside Dhaka'
        : 'Free delivery';
  return `${tk(o.insideFee)} inside · ${tk(o.outsideFee)} outside`;
}

export function DeliveryOffersScreen(props: {
  offers: DeliveryOfferDto[];
  products: LandingProductChoice[];
  landingPages: PageChoice[];
  insideFee: number;
  outsideFee: number;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

function Screen({
  offers,
  products,
  landingPages,
  insideFee,
  outsideFee,
  manage,
}: {
  offers: DeliveryOfferDto[];
  products: LandingProductChoice[];
  landingPages: PageChoice[];
  insideFee: number;
  outsideFee: number;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<DeliveryOfferDto | 'new' | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const live = offers.filter((o) => o.live);
  const free = live.filter((o) => o.kind === 'free').length;

  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi
          label="Running offers"
          icon="check"
          value={String(live.length)}
          hint={`${offers.length} in total`}
          color="var(--ok)"
        />
        <Kpi
          label="Free delivery offers"
          icon="truck"
          value={String(free)}
          hint={`${live.length - free} with a custom charge`}
          color="var(--brand)"
        />
        <Kpi
          label="Orders that used one"
          icon="bag"
          value={String(offers.reduce((n, o) => n + o.used, 0))}
          hint="All time"
          color="var(--info)"
        />
        <Kpi
          label="Normal delivery charge"
          icon="cash"
          value={`${tk(insideFee)} / ${tk(outsideFee)}`}
          hint="Inside / outside Dhaka · set in Store settings"
          color="var(--warn)"
        />
      </div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Free or custom delivery for chosen products, chosen landing pages, or every order over an
          amount. If more than one offer fits an order, the customer gets the lowest charge.
        </p>
        {manage ? (
          <button
            type="button"
            className="btn primary"
            style={{ flex: 'none' }}
            onClick={() => setEditing('new')}
          >
            <Icon name="plus" />
            Create delivery offer
          </button>
        ) : null}
      </div>
      <div className="cp-grid">
        {offers.length ? (
          offers.map((o) => (
            <div className={`card dr-card ${o.live ? '' : 'off'}`} key={o.id}>
              <div className="cp-top">
                <div className="row" style={{ gap: 10, minWidth: 0, flex: 1 }}>
                  <span className={`dr-ic ${o.kind}`}>
                    <Icon name="truck" />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <b className="ell" style={{ display: 'block' }}>
                      {o.name}
                    </b>
                    <div className="small muted">{TARGET_LABEL[o.target]}</div>
                  </div>
                </div>
                {manage ? (
                  <label className="tg" title="Turn on or off">
                    <input
                      type="checkbox"
                      checked={o.isActive}
                      disabled={pending}
                      onChange={(e) =>
                        start(async () => {
                          const r = await setDeliveryOfferActive(o.id, e.target.checked);
                          if (!r.ok) return toast(r.error);
                          toast(`${o.name} turned ${e.target.checked ? 'on' : 'off'}`);
                          router.refresh();
                        })
                      }
                    />
                    <span></span>
                  </label>
                ) : null}
              </div>
              <div className={`dr-val ${o.kind}`}>
                {valueText(o)}
                {o.target !== 'landing' && o.minSubtotal ? (
                  <small> · order over {tk(o.minSubtotal)}</small>
                ) : null}
              </div>
              <div className="dr-chips">
                {o.target === 'products' ? (
                  o.products.map((p) => (
                    <span className="dr-chip" key={p.id}>
                      <span className="thumb" style={{ width: 20, height: 20, overflow: 'hidden' }}>
                        {p.image ? <img className="pi-photo" src={p.image} alt="" /> : null}
                      </span>
                      <span className="ell">{p.name}</span>
                    </span>
                  ))
                ) : o.target === 'landing' ? (
                  o.landingPages.map((p) => (
                    <span className="dr-chip" key={p.id}>
                      <Icon name="note" />
                      <span className="ell">/lp/{p.slug}</span>
                    </span>
                  ))
                ) : (
                  <span className="dr-chip">
                    <Icon name="bag" />
                    Every order over {tk(o.minSubtotal)}
                  </span>
                )}
              </div>
              <div
                className="row small muted"
                style={{ justifyContent: 'space-between', marginTop: 'auto' }}
              >
                <span>
                  Used in{' '}
                  <b className="num" style={{ color: 'var(--ink)' }}>
                    {o.used}
                  </b>{' '}
                  orders
                  {o.endsOn
                    ? ` · ends ${new Date(`${o.endsOn}T12:00:00+06:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Dhaka' })}`
                    : ''}
                </span>
                <span
                  className={`pill ${o.live ? 't-confirmed' : 't-returned'}`}
                  style={{ fontSize: 11 }}
                >
                  <span className="dot"></span>
                  {o.live ? 'Running' : o.isActive ? 'Ended' : 'Off'}
                </span>
              </div>
              {manage ? (
                <div className="row">
                  <button type="button" className="btn sm" onClick={() => setEditing(o)}>
                    <Icon name="edit" />
                    Edit
                  </button>
                  <span style={{ flex: 1 }}></span>
                  <button
                    type="button"
                    className={`ibtn sm red ${sure === o.id ? 'sure' : ''}`}
                    aria-label="Delete"
                    title={sure === o.id ? 'Click again to delete' : 'Delete'}
                    disabled={pending}
                    onClick={() => {
                      if (sure !== o.id) {
                        setSure(o.id);
                        toast('Click the bin again to delete this offer');
                        return;
                      }
                      start(async () => {
                        const r = await deleteDeliveryOffer(o.id);
                        if (!r.ok) return toast(r.error);
                        toast('Delivery offer deleted');
                        router.refresh();
                      });
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              ) : null}
            </div>
          ))
        ) : (
          <div className="empty">No delivery offers yet.</div>
        )}
      </div>
      {editing ? (
        <OfferModal
          offer={editing === 'new' ? null : editing}
          products={products}
          landingPages={landingPages}
          insideFee={insideFee}
          outsideFee={outsideFee}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast('Delivery offer saved');
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

function OfferModal({
  offer,
  products,
  landingPages,
  insideFee,
  outsideFee,
  onClose,
  onSaved,
}: {
  offer: DeliveryOfferDto | null;
  products: LandingProductChoice[];
  landingPages: PageChoice[];
  insideFee: number;
  outsideFee: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState<DeliveryOfferInput>(
    offer
      ? {
          name: offer.name,
          target: offer.target,
          minSubtotal: offer.minSubtotal,
          productIds: offer.productIds,
          landingPageIds: offer.landingPageIds,
          kind: offer.kind,
          insideFee: offer.insideFee,
          outsideFee: offer.outsideFee,
          zone: offer.zone,
          isActive: offer.isActive,
          endsOn: offer.endsOn,
        }
      : {
          name: '',
          target: 'products',
          minSubtotal: 0,
          productIds: [],
          landingPageIds: [],
          kind: 'free',
          insideFee,
          outsideFee,
          zone: 'both',
          isActive: true,
          endsOn: null,
        },
  );
  const [q, setQ] = useState('');
  const num = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
  const seg = <T extends string>(cur: T, opts: [T, string][], set: (v: T) => void) => (
    <div className="seg dr-seg">
      {opts.map(([v, l]) => (
        <button key={v} type="button" className={cur === v ? 'on' : ''} onClick={() => set(v)}>
          {l}
        </button>
      ))}
    </div>
  );
  const toggle = (key: 'productIds' | 'landingPageIds', id: string, on: boolean) =>
    setF((x) => ({
      ...x,
      [key]: on ? [...x[key], id] : x[key].filter((v) => v !== id),
    }));
  const shown = products.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));

  const save = () => {
    setError(null);
    if (!f.name.trim()) return setError('Give the offer a name.');
    if (f.target === 'products' && !f.productIds.length)
      return setError('Choose at least one product.');
    if (f.target === 'landing' && !f.landingPageIds.length)
      return setError('Choose at least one landing page.');
    if (f.target === 'all' && f.minSubtotal < 1) return setError('Enter the order amount.');
    start(async () => {
      const r = await saveDeliveryOffer(offer?.id ?? null, f);
      if (!r.ok) return setError(r.error);
      onSaved();
    });
  };

  return (
    <Modal
      title={offer ? 'Edit delivery offer' : 'Create delivery offer'}
      subtitle="Free or custom delivery charge"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            {pending ? 'Saving…' : 'Save offer'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error ? (
          <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
            <Icon name="alert" />
            <span>{error}</span>
          </div>
        ) : null}
        <label className="fl">
          Offer name
          <input
            className="inp"
            maxLength={100}
            value={f.name}
            placeholder="e.g. Hair brush: free delivery"
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </label>
        <div className="fl">
          <span>Applies to</span>
          {seg<DeliveryOfferTarget>(
            f.target,
            [
              ['products', 'Specific products'],
              ['landing', 'Landing pages'],
              ['all', 'All orders over an amount'],
            ],
            (v) => setF({ ...f, target: v }),
          )}
        </div>
        {f.target === 'products' ? (
          <>
            <div className="fl">
              <span>
                Choose products <small className="muted">· {f.productIds.length} selected</small>
              </span>
              <input
                className="inp"
                placeholder="Search products"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <div className="dr-list">
                {shown.map((p) => {
                  const on = f.productIds.includes(p.id);
                  return (
                    <label className={`dr-pick ${on ? 'on' : ''}`} key={p.id}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => toggle('productIds', p.id, e.target.checked)}
                      />
                      <span className="thumb" style={{ width: 28, height: 28, overflow: 'hidden' }}>
                        {p.image ? <img className="pi-photo" src={p.image} alt="" /> : null}
                      </span>
                      <span className="ell" style={{ flex: 1 }}>
                        {p.name}
                        {p.isActive ? '' : ' (hidden)'}
                      </span>
                      <span className="small muted num">{tk(p.price)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <label className="fl">
              Only when the products total is over ৳ <small className="muted">(optional)</small>
              <input
                className="inp num"
                inputMode="numeric"
                value={f.minSubtotal || ''}
                placeholder="0"
                onChange={(e) => setF({ ...f, minSubtotal: num(e.target.value) })}
              />
            </label>
          </>
        ) : null}
        {f.target === 'landing' ? (
          <div className="fl">
            <span>
              Choose landing pages{' '}
              <small className="muted">· {f.landingPageIds.length} selected</small>
            </span>
            <div className="dr-list">
              {landingPages.length ? (
                landingPages.map((p) => {
                  const on = f.landingPageIds.includes(p.id);
                  return (
                    <label className={`dr-pick ${on ? 'on' : ''}`} key={p.id}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => toggle('landingPageIds', p.id, e.target.checked)}
                      />
                      <span className="dr-lpi">
                        <Icon name="note" />
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span className="ell" style={{ display: 'block' }}>
                          {p.title}
                        </span>
                        <span className="small muted">
                          /lp/{p.slug} · {p.status}
                        </span>
                      </span>
                    </label>
                  );
                })
              ) : (
                <span className="small muted">No landing pages yet.</span>
              )}
            </div>
          </div>
        ) : null}
        {f.target === 'all' ? (
          <label className="fl">
            Products total over ৳
            <input
              className="inp num"
              inputMode="numeric"
              value={f.minSubtotal || ''}
              placeholder="e.g. 1500"
              onChange={(e) => setF({ ...f, minSubtotal: num(e.target.value) })}
            />
          </label>
        ) : null}
        <div className="fl">
          <span>Delivery charge</span>
          {seg<'free' | 'custom'>(
            f.kind,
            [
              ['free', 'Free delivery'],
              ['custom', 'Custom charge'],
            ],
            (v) => setF({ ...f, kind: v }),
          )}
        </div>
        {f.kind === 'custom' ? (
          <div className="grid2">
            <label className="fl">
              Inside Dhaka ৳
              <input
                className="inp num"
                inputMode="numeric"
                value={f.insideFee}
                onChange={(e) => setF({ ...f, insideFee: num(e.target.value) })}
              />
            </label>
            <label className="fl">
              Outside Dhaka ৳
              <input
                className="inp num"
                inputMode="numeric"
                value={f.outsideFee}
                onChange={(e) => setF({ ...f, outsideFee: num(e.target.value) })}
              />
            </label>
          </div>
        ) : (
          <div className="fl">
            <span>Free for</span>
            {seg<DeliveryOfferZone>(
              f.zone,
              [
                ['both', 'All of Bangladesh'],
                ['inside', 'Inside Dhaka only'],
                ['outside', 'Outside Dhaka only'],
              ],
              (v) => setF({ ...f, zone: v }),
            )}
          </div>
        )}
        <label className="fl">
          Ends on <small className="muted">(leave empty to keep running)</small>
          <input
            className="inp"
            type="date"
            value={f.endsOn ?? ''}
            onChange={(e) => setF({ ...f, endsOn: e.target.value || null })}
          />
        </label>
        <label className="tg">
          <input
            type="checkbox"
            checked={f.isActive}
            onChange={(e) => setF({ ...f, isActive: e.target.checked })}
          />
          <span></span>
          On
        </label>
        <div className="dr-prev">
          <Icon name="truck" />
          <span>
            Customer sees{' '}
            <b>
              {f.kind === 'free'
                ? valueText(f)
                : `Delivery ${tk(f.insideFee)} inside Dhaka, ${tk(f.outsideFee)} outside`}
            </b>{' '}
            instead of {tk(insideFee)} / {tk(outsideFee)}
          </span>
        </div>
      </div>
    </Modal>
  );
}
