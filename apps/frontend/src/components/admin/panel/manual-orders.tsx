'use client';

import {
  bundleDiscount,
  bundleSurcharge,
  bundleTotal,
  type CustomerHint,
  DISTRICTS,
  ORDER_FROM_SOURCES,
  type PanelStaff,
  type PosCatalog,
  type PosProduct,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { customerHint, savePanelOrder } from '@/app/admin/(panel)/orders/panel-actions';
import { useStoreSettings } from '@/components/store/providers/store-settings';
import { Icon } from '../demo-icon';
import { CustomerHintLine, feeFor } from './order-form-modal';
import { SRC } from './orders-panel';
import { Avatar, Modal, tk, ToastProvider, useToast } from './panel-ui';

interface Line {
  productId: string;
  variantId: string | null;
  quantity: number;
  /** pieces of the Bundle & Save offer picked for this line; null = single pieces */
  bundle: number | null;
}
const RANGES: Record<string, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '15d': 'Last 15 days',
  '30d': 'Last 30 days',
};
const SORTED = [...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name));
const unitOf = (p: PosProduct, variantId: string | null) => {
  const v = variantId ? p.variants.find((x) => x.id === variantId) : undefined;
  return { price: v?.price ?? p.price, stock: Math.min(v?.stock ?? p.stock, 100) };
};
/** The line's bundle (only while its pieces match), its full price and the bundle discount. */
const moneyOf = (p: PosProduct, l: Line) => {
  const price = unitOf(p, l.variantId).price;
  const bundle =
    l.bundle !== null && l.quantity === l.bundle
      ? (p.bundles.find((b) => b.quantity === l.bundle) ?? null)
      : null;
  // a bundle set above its pieces one by one sells at its own price (as the API)
  const full = price * l.quantity + (bundle ? bundleSurcharge(price, l.quantity, bundle) : 0);
  const off = bundle ? bundleDiscount(price, l.quantity, bundle) : 0;
  return { price, bundle, full, off, total: full - off };
};

export function ManualOrders(props: {
  catalog: PosCatalog;
  summary: { range: string; orders: number; value: number }[];
  staff: PanelStaff[];
  me: string;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** The demo's POS · Manual order page. */
function Screen({
  catalog,
  summary,
  staff,
  me,
  manage,
}: {
  catalog: PosCatalog;
  summary: { range: string; orders: number; value: number }[];
  staff: PanelStaff[];
  me: string;
  manage: boolean;
}) {
  const store = useStoreSettings();
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [cart, setCart] = useState<Line[]>([]);
  /** Inside Dhaka (true) / Outside (false) picked by hand; null = the district's zone */
  const [zonePick, setZonePick] = useState<boolean | null>(null);
  const [f, setF] = useState({
    phone: '',
    name: '',
    address: '',
    district: 'dhaka',
    source: 'Phone call',
    discount: 0,
    advance: 0,
    team: me,
    note: '',
  });
  const [hint, setHint] = useState<CustomerHint | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "Place order" opens the review first; the order is saved from its Confirm button
  const [reviewing, setReviewing] = useState(false);
  const [pending, start] = useTransition();
  const byId = useMemo(() => new Map(catalog.products.map((p) => [p.id, p])), [catalog]);

  const phoneOk = /^01\d{9}$/.test(f.phone);
  useEffect(() => {
    if (!phoneOk) return;
    const t = window.setTimeout(
      () => void customerHint(f.phone).then((r) => setHint(r.ok ? r.data : null)),
      300,
    );
    return () => window.clearTimeout(t);
  }, [f.phone, phoneOk]);

  const visible = catalog.products.filter(
    (p) =>
      (!dept || p.department === dept) &&
      (!q.trim() || `${p.name} ${p.sku}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const sub = cart.reduce((n, l) => {
    const p = byId.get(l.productId);
    return p ? n + moneyOf(p, l).full : n;
  }, 0);
  // Bundle & Save discounts (the API prices them the same way)
  const bundleOff = cart.reduce((n, l) => {
    const p = byId.get(l.productId);
    return p ? n + moneyOf(p, l).off : n;
  }, 0);
  // demo posZone: Inside Dhaka / Outside follows the district until staff pick one
  const districtInside = feeFor(f.district, store) === store.deliveryInsideDhaka;
  const zoneIn = zonePick ?? districtInside;
  const delivery = zoneIn ? store.deliveryInsideDhaka : store.deliveryOutsideDhaka;
  const total = Math.max(0, sub - bundleOff + delivery - f.discount);
  const due = Math.max(0, total - f.advance);
  const count = cart.reduce((n, l) => n + l.quantity, 0);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const num = (v: string) => Math.max(0, Math.floor(Number(v.replace(/\D/g, '')) || 0));

  const add = (p: PosProduct) => {
    const variant = p.variants.find((v) => v.stock > 0) ?? null;
    if (p.variants.length && !variant) return;
    const variantId = variant?.id ?? null;
    setCart((c) => {
      const ex = c.find((l) => l.productId === p.id && l.variantId === variantId);
      if (!ex) return [...c, { productId: p.id, variantId, quantity: 1, bundle: null }];
      return c.map((l) =>
        l === ex
          ? { ...l, quantity: Math.min(l.quantity + 1, unitOf(p, variantId).stock), bundle: null }
          : l,
      );
    });
  };
  const update = (k: number, change: Partial<Line>) =>
    setCart((c) =>
      c.flatMap((l, i) => {
        if (i !== k) return [l];
        const next = { ...l, ...change };
        if (next.quantity < 1) return [];
        const p = byId.get(next.productId);
        const quantity = p
          ? Math.min(next.quantity, unitOf(p, next.variantId).stock)
          : next.quantity;
        // a bundle the stock can't fill goes back to single pieces
        return [{ ...next, quantity, bundle: next.bundle === quantity ? next.bundle : null }];
      }),
    );

  const review = () => {
    if (!f.name.trim() || !phoneOk || !f.address.trim())
      return toast("Add the customer's name, an 11-digit mobile number and address");
    if (hint?.blocked) return toast('This number is on the block list. Unblock it first.');
    setError(null);
    setReviewing(true);
  };

  const place = () => {
    setError(null);
    start(async () => {
      const r = await savePanelOrder(null, {
        customerName: f.name,
        phone: f.phone,
        address: f.address,
        district: f.district,
        status: 'confirmed',
        assignedToId: f.team || null,
        source: f.source,
        payment: f.advance ? 'bKash advance + COD' : 'Cash on delivery',
        items: cart.map((l) => {
          const m = moneyOf(byId.get(l.productId)!, l);
          return {
            productId: l.productId,
            variantId: l.variantId,
            quantity: l.quantity,
            unitPrice: m.price,
            ...(m.bundle ? { bundle: true } : {}),
          };
        }),
        delivery,
        discount: f.discount,
        advance: f.advance,
        note: f.note || null,
      });
      if (!r.ok) return setError(r.error);
      setReviewing(false);
      toast(`Order #${r.data.number} placed and confirmed`);
      setCart([]);
      setF((s) => ({ ...s, phone: '', name: '', address: '', discount: 0, advance: 0, note: '' }));
      setZonePick(null);
      router.push('/admin/orders?source=manual');
    });
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h2 className="section-title">Manual orders</h2>
        <span className="small muted">
          Orders added by the team from WhatsApp, calls, Facebook, Instagram and TikTok
        </span>
      </div>
      <div className="msum">
        {summary.map((s) => (
          <Link
            key={s.range}
            href={`/admin/orders?source=manual&date=${s.range}`}
            className="card msum-t"
            style={{ color: 'inherit', textDecoration: 'none' }}
            title="See these manual orders"
          >
            <span className="small muted">{RANGES[s.range]}</span>
            <b className="num">
              {s.orders} <span>{s.orders === 1 ? 'order' : 'orders'}</span>
            </b>
            <span className="num">{tk(s.value)}</span>
          </Link>
        ))}
      </div>

      <div className="pos">
        <div>
          <div className="toolbar">
            <div className="search has-x">
              <Icon name="search" />
              <input
                className="inp"
                placeholder="Search products"
                aria-label="Search products"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <button
                type="button"
                className="search-x"
                aria-label="Clear search"
                title="Clear search"
                hidden={!q}
                onClick={() => setQ('')}
              >
                <Icon name="x" />
              </button>
            </div>
          </div>
          <div className="chips">
            <button type="button" className={dept ? 'chip' : 'chip on'} onClick={() => setDept('')}>
              All
            </button>
            {catalog.departments.map((d) => (
              <button
                key={d.id}
                type="button"
                className={dept === d.id ? 'chip on' : 'chip'}
                onClick={() => setDept(d.id)}
              >
                {d.name}
              </button>
            ))}
          </div>
          <div className="pgrid">
            {visible.length ? (
              visible.map((p) => {
                const stock = p.variants.length
                  ? p.variants.reduce((n, v) => n + Math.max(0, v.stock), 0)
                  : p.stock;
                const inCart = cart
                  .filter((l) => l.productId === p.id)
                  .reduce((n, l) => n + l.quantity, 0);
                const off = p.compareAtPrice
                  ? Math.round((1 - p.price / p.compareAtPrice) * 100)
                  : 0;
                const out = stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="pcard"
                    disabled={out || !manage}
                    style={out ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                    onClick={() => add(p)}
                  >
                    {off ? <span className="off">−{off}%</span> : null}
                    {inCart ? <span className="incart">{inCart} in cart</span> : null}
                    <div className="pimg">
                      {p.image ? (
                        <img src={p.image} alt="" loading="lazy" />
                      ) : (
                        <Icon name="image" />
                      )}
                    </div>
                    <div className="nm">{p.name}</div>
                    <div className="pr">
                      <b className="num">{tk(p.price)}</b>
                      {p.compareAtPrice ? <s className="num">{tk(p.compareAtPrice)}</s> : null}
                    </div>
                    <div
                      className="stock"
                      style={stock <= 5 ? { color: 'var(--bad)', fontWeight: 600 } : undefined}
                    >
                      {out ? 'Out of stock' : `${stock} in stock`}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="empty">No product found.</div>
            )}
          </div>
        </div>

        <div className="card cart">
          <div className="m-head">
            <div className="grow">
              <h3>New manual order</h3>
              <div className="small muted">{count} items</div>
            </div>
            {cart.length ? (
              <button type="button" className="btn sm ghost" onClick={() => setCart([])}>
                Clear
              </button>
            ) : null}
          </div>
          <div className="m-body">
            <div>
              {cart.length ? (
                cart.map((l, k) => {
                  const p = byId.get(l.productId);
                  if (!p) return null;
                  const u = unitOf(p, l.variantId);
                  const m = moneyOf(p, l);
                  return (
                    <div key={`${l.productId}:${l.variantId ?? ''}`} className="cline">
                      <div className="thumb">{p.image ? <img src={p.image} alt="" /> : null}</div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.25 }}>
                          {p.name}
                        </div>
                        <div className="small muted num">{tk(u.price)} each</div>
                        {p.variants.length ? (
                          <select
                            className="inp"
                            style={{ marginTop: 4, padding: '4px 8px', fontSize: 12 }}
                            aria-label={`Variant of ${p.name}`}
                            value={l.variantId ?? ''}
                            onChange={(e) => update(k, { variantId: e.target.value })}
                          >
                            {p.variants.map((v) => (
                              <option key={v.id} value={v.id} disabled={v.stock < 1}>
                                {v.stock < 1 ? `${v.title} (sold out)` : v.title}
                              </option>
                            ))}
                          </select>
                        ) : null}
                        {p.bundles.length ? (
                          <div
                            role="radiogroup"
                            aria-label={`Bundle & Save for ${p.name}`}
                            style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}
                          >
                            {[null, ...p.bundles].map((b) => {
                              const pieces = b?.quantity ?? 1;
                              const on = b ? m.bundle?.quantity === b.quantity : !m.bundle;
                              const price = b ? bundleTotal(u.price, pieces, b) : u.price;
                              return (
                                <button
                                  key={pieces}
                                  type="button"
                                  role="radio"
                                  aria-checked={on}
                                  className={`btn sm${on ? ' primary' : ''}`}
                                  style={{ padding: '2px 8px', fontSize: 11.5 }}
                                  disabled={pieces > u.stock}
                                  title={pieces > u.stock ? 'Not enough stock' : undefined}
                                  onClick={() =>
                                    update(k, {
                                      quantity: b ? pieces : 1,
                                      bundle: b ? pieces : null,
                                    })
                                  }
                                >
                                  {b ? b.title || `${pieces} pcs` : '1 pc'} · {tk(price)}
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-end',
                          gap: 4,
                        }}
                      >
                        <div className="qty">
                          <button
                            type="button"
                            aria-label="Less"
                            onClick={() => update(k, { quantity: l.quantity - 1, bundle: null })}
                          >
                            −
                          </button>
                          <span>{l.quantity}</span>
                          <button
                            type="button"
                            aria-label="More"
                            onClick={() => update(k, { quantity: l.quantity + 1, bundle: null })}
                          >
                            +
                          </button>
                        </div>
                        {m.off ? <s className="num small muted">{tk(m.full)}</s> : null}
                        <b className="num small">{tk(m.total)}</b>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="empty" style={{ padding: '24px 10px' }}>
                  <Icon name="bag" />
                  <br />
                  Tap a product to add it
                </div>
              )}
            </div>
            <fieldset
              disabled={!manage}
              style={{
                border: 0,
                padding: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div className="grid2">
                <label className="fl">
                  Mobile number
                  <input
                    className="inp"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="01XXXXXXXXX"
                    value={f.phone}
                    onChange={(e) => set('phone', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="fl">
                  Customer name
                  <input
                    className="inp"
                    maxLength={100}
                    value={f.name}
                    onChange={(e) => set('name', e.target.value)}
                  />
                </label>
              </div>
              <CustomerHintLine phone={f.phone} hint={phoneOk ? hint : null} />
              <label className="fl">
                Address
                <input
                  className="inp"
                  maxLength={500}
                  placeholder="House, road, area"
                  value={f.address}
                  onChange={(e) => set('address', e.target.value)}
                />
              </label>
              <label className="fl">
                District
                <select
                  className="inp"
                  value={f.district}
                  onChange={(e) => {
                    set('district', e.target.value);
                    // a new district brings its own zone back
                    setZonePick(null);
                  }}
                >
                  {SORTED.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid2">
                <label className="fl">
                  Discount
                  <input
                    className="inp num"
                    inputMode="numeric"
                    value={f.discount}
                    onChange={(e) => set('discount', num(e.target.value))}
                  />
                </label>
                <label className="fl">
                  Advance paid
                  <input
                    className="inp num"
                    inputMode="numeric"
                    value={f.advance}
                    onChange={(e) => set('advance', num(e.target.value))}
                  />
                </label>
              </div>
              <label className="fl">
                Note
                <input
                  className="inp"
                  maxLength={2000}
                  placeholder="Optional"
                  value={f.note}
                  onChange={(e) => set('note', e.target.value)}
                />
              </label>
              {/* demo pagePOS "Confirm before placing": where the order came from and who took it */}
              <div className="pos-who">
                <div className="pw-h">
                  <Icon name="check" />
                  Confirm before placing
                </div>
                <div className="pw-l">Order from</div>
                <div className="src-tiles">
                  {ORDER_FROM_SOURCES.map((x) => {
                    const c = SRC[x] ?? { c: '#5E6470', i: 'globe' as const };
                    return (
                      <button
                        key={x}
                        type="button"
                        className={`st-t ${f.source === x ? 'on' : ''}`}
                        style={{ '--sc': c.c } as React.CSSProperties}
                        aria-pressed={f.source === x}
                        onClick={() => set('source', x)}
                      >
                        <span className="st-i">
                          <Icon name={c.i} />
                        </span>
                        {x}
                      </button>
                    );
                  })}
                </div>
                <div className="pw-l">Team member</div>
                {staff.length ? (
                  <div className="tm-pick">
                    {staff.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`tp ${f.team === s.id ? 'on' : ''}`}
                        title={f.team === s.id ? `${s.name} · tap again for nobody` : s.name}
                        aria-pressed={f.team === s.id}
                        onClick={() => set('team', f.team === s.id ? '' : s.id)}
                      >
                        <Avatar name={s.name} src={s.avatar} size={40} />
                        <span>{s.name.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="small muted">No team members yet</span>
                )}
              </div>
            </fieldset>
            <div className="sum">
              <div>
                <span>Subtotal</span>
                <span className="num">{tk(sub)}</span>
              </div>
              <div>
                <span>
                  Delivery
                  <span className="seg" style={{ marginLeft: 6 }}>
                    <button
                      type="button"
                      className={zoneIn ? 'on' : undefined}
                      aria-pressed={zoneIn}
                      onClick={() => setZonePick(true)}
                    >
                      Inside Dhaka
                    </button>
                    <button
                      type="button"
                      className={zoneIn ? undefined : 'on'}
                      aria-pressed={!zoneIn}
                      onClick={() => setZonePick(false)}
                    >
                      Outside
                    </button>
                  </span>
                </span>
                <span className="num">{delivery === 0 ? 'Free' : tk(delivery)}</span>
              </div>
              {bundleOff ? (
                <div>
                  <span>Bundle discount</span>
                  <span className="num">−{tk(bundleOff)}</span>
                </div>
              ) : null}
              {f.discount ? (
                <div>
                  <span>Discount</span>
                  <span className="num">−{tk(f.discount)}</span>
                </div>
              ) : null}
              <div className="tot">
                <span>Total</span>
                <span className="num">{tk(total)}</span>
              </div>
              <div style={{ color: 'var(--brand-deep)', fontWeight: 700 }}>
                <span>Cash to collect</span>
                <span className="num">{tk(due)}</span>
              </div>
            </div>
            {error ? (
              <div
                className="cust-hint"
                style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
                role="alert"
              >
                <Icon name="alert" />
                <span>{error}</span>
              </div>
            ) : null}
          </div>
          <div className="m-foot" style={{ borderRadius: '0 0 var(--r) var(--r)' }}>
            {manage ? (
              <button
                type="button"
                className="btn primary"
                style={{ width: '100%', justifyContent: 'center', padding: 11 }}
                disabled={!cart.length || pending}
                onClick={review}
              >
                <Icon name="check" />
                {pending ? 'Placing…' : `Place order · ${tk(total)}`}
              </button>
            ) : (
              <span className="small muted" style={{ margin: '0 auto' }}>
                You can view manual orders but not place them.
              </span>
            )}
          </div>
        </div>
      </div>
      {reviewing ? (
        <ReviewOrder
          staff={staff.find((s) => s.id === f.team) ?? null}
          source={f.source}
          customer={{
            name: f.name.trim(),
            phone: f.phone,
            address: f.address.trim(),
            district: DISTRICTS.find((d) => d.key === f.district)?.name ?? f.district,
          }}
          zoneIn={zoneIn}
          lines={cart.flatMap((l) => {
            const p = byId.get(l.productId);
            if (!p) return [];
            const v = p.variants.find((x) => x.id === l.variantId);
            const m = moneyOf(p, l);
            return [
              {
                key: `${l.productId}:${l.variantId ?? ''}`,
                name: p.name,
                variant: v?.title ?? null,
                image: p.image,
                quantity: l.quantity,
                price: m.price,
                total: m.total,
                bundle: m.bundle ? m.bundle.title || `${m.bundle.quantity} pcs` : null,
              },
            ];
          })}
          totals={{
            sub,
            delivery,
            discount: bundleOff + f.discount,
            total,
            advance: f.advance,
            due,
          }}
          error={error}
          pending={pending}
          onEdit={() => {
            setReviewing(false);
            setError(null);
          }}
          onConfirm={place}
        />
      ) : null}
    </>
  );
}

/** "Review order": everything about the manual order, checked before it is placed. */
function ReviewOrder({
  staff,
  source,
  customer,
  zoneIn,
  lines,
  totals,
  error,
  pending,
  onEdit,
  onConfirm,
}: {
  staff: PanelStaff | null;
  source: string;
  customer: { name: string; phone: string; address: string; district: string };
  zoneIn: boolean;
  lines: {
    key: string;
    name: string;
    variant: string | null;
    image: string | null;
    quantity: number;
    price: number;
    /** the line after its bundle discount */
    total: number;
    /** the Bundle & Save offer's name, when the line is one */
    bundle: string | null;
  }[];
  totals: {
    sub: number;
    delivery: number;
    discount: number;
    total: number;
    advance: number;
    due: number;
  };
  error: string | null;
  pending: boolean;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  const src = SRC[source] ?? { c: '#5E6470', i: 'globe' as const };
  const zone = zoneIn ? 'Inside Dhaka' : 'Outside Dhaka';
  return (
    <Modal
      title="Review order"
      subtitle="Check everything before you place it"
      onClose={() => !pending && onEdit()}
      footer={
        <>
          <button type="button" className="btn" disabled={pending} onClick={onEdit}>
            <Icon name="edit" />
            Edit
          </button>
          <button
            type="button"
            className="btn primary"
            style={{ marginLeft: 'auto' }}
            disabled={pending}
            onClick={onConfirm}
          >
            <Icon name="check" />
            {pending ? 'Placing…' : 'Confirm & place order'}
          </button>
        </>
      }
    >
      <div className="ro-who">
        <div>
          <div className="ro-k">Team member</div>
          {staff ? (
            <div className="ro-v">
              <Avatar name={staff.name} src={staff.avatar} size={24} />
              {staff.name}
            </div>
          ) : (
            <div className="ro-v">Nobody</div>
          )}
          <div className="ro-s">Took this order</div>
        </div>
        <div>
          <div className="ro-k">Order from</div>
          <div className="ro-v">
            <span className="ro-src" style={{ color: src.c }}>
              <Icon name={src.i} />
            </span>
            {source}
          </div>
          <div className="ro-s">Manual order</div>
        </div>
      </div>
      <div className="ro-cust">
        <div className="ro-cust-h">
          <div>
            <div className="ro-name">{customer.name}</div>
            <div className="small muted num">{customer.phone}</div>
          </div>
          <span className={`ro-zone${zoneIn ? '' : ' out'}`}>{zone}</span>
        </div>
        <div className="ro-addr">
          <Icon name="pin" />
          <div>
            <div className="ro-a1">{customer.address}</div>
            <div className="small muted">
              {customer.district} · {zone}
            </div>
          </div>
        </div>
      </div>
      <div className="ro-items">
        <div className="ro-row ro-head">
          <span>Product</span>
          <span>Qty</span>
          <span>Price</span>
          <span>Total</span>
        </div>
        {lines.map((l) => (
          <div key={l.key} className="ro-row">
            <div className="ro-prod">
              <span className="thumb">{l.image ? <img src={l.image} alt="" /> : null}</span>
              <span>
                {l.name}
                {l.variant ? <small>{l.variant}</small> : null}
                {l.bundle ? <small>Bundle: {l.bundle}</small> : null}
              </span>
            </div>
            <span className="num">{l.quantity}</span>
            <span className="num">{tk(l.price)}</span>
            <b className="num">{tk(l.total)}</b>
          </div>
        ))}
      </div>
      <div className="ro-sum">
        <div>
          <span>Product price</span>
          <b className="num">{tk(totals.sub)}</b>
        </div>
        <div>
          <span>Delivery charge · {zone}</span>
          <b className="num">{totals.delivery ? `+${tk(totals.delivery)}` : 'Free'}</b>
        </div>
        <div>
          <span>Discount</span>
          <b className="num">{totals.discount ? `−${tk(totals.discount)}` : '–'}</b>
        </div>
        <div className="ro-tot">
          <span>Total amount</span>
          <b className="num">{tk(totals.total)}</b>
        </div>
        <div>
          <span>Advance paid</span>
          <b className="num">{totals.advance ? `−${tk(totals.advance)}` : '–'}</b>
        </div>
        <div className="ro-cod">
          <span>COD · cash to collect</span>
          <b className="num">{tk(totals.due)}</b>
        </div>
      </div>
      {error ? (
        <div
          className="cust-hint"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)', marginTop: 12 }}
          role="alert"
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
    </Modal>
  );
}
