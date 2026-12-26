'use client';

import {
  bundleDiscount,
  bundleSurcharge,
  bundleTotal,
  type CustomerHint,
  DISTRICTS,
  ORDER_PAYMENTS,
  ORDER_SOURCES,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type OrderStatusName,
  type PanelOrderDetail,
  type PanelStaff,
  type PosCatalog,
  type DeliveryFees,
  deliveryFee,
  districtByKey,
} from '@ehans/shared';
import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  customerHint,
  panelProducts,
  savePanelOrder,
} from '@/app/admin/(panel)/orders/panel-actions';
import { useStoreSettings } from '@/components/store/providers/store-settings';
import { Icon } from '../demo-icon';
import { OrderViewersNotice, useOrderViewers } from './order-presence';
import { clock, Modal, tk, useToast } from './panel-ui';
import { PaymentLine } from './payment-line';

export interface FormLine {
  productId: string;
  variantId: string | null;
  name: string;
  variantTitle: string | null;
  image: string | null;
  unitPrice: number;
  quantity: number;
  stock?: number;
  /**
   * Bundle & Save offer picked here (its pieces), priced by the API as at checkout; null = picked
   * "No bundle"; undefined = left as saved.
   */
  bundle?: number | null;
  /** this line's bundle saving already inside the order's discount (storefront bundle orders) */
  saved?: number;
}

export interface FormSeed {
  customerName: string;
  phone: string;
  altPhone: string;
  address: string;
  district: string;
  status: OrderStatusName;
  assignedToId: string;
  source: string;
  payment: string;
  items: FormLine[];
  delivery: number;
  discount: number;
  advance: number;
  recoveredFromId?: string | null;
}

const SORTED = [...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name));
/** Delivery charge for a district, from Settings → Store settings. */
export const feeFor = (district: string, fees: DeliveryFees) =>
  deliveryFee(districtByKey(district)?.zone ?? 'outside_dhaka', fees);

export function seedFromOrder(o: PanelOrderDetail): FormSeed {
  return {
    customerName: o.customerName,
    phone: o.phone,
    altPhone: o.altPhone ?? '',
    address: o.address,
    district: o.districtKey ?? 'dhaka',
    status: o.status,
    assignedToId: o.assignedTo?.id ?? '',
    source: o.source,
    payment: o.payment === 'cod' ? 'Cash on delivery' : o.payment,
    items: o.items
      .filter((i) => i.productId)
      .map((i) => ({
        productId: i.productId!,
        variantId: i.variantId,
        name: i.name,
        variantTitle: i.variantTitle,
        image: i.image,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        saved: Math.max(0, i.unitPrice * i.quantity - (i.lineTotal ?? i.unitPrice * i.quantity)),
      })),
    delivery: o.delivery,
    discount: o.discount,
    advance: o.advance,
  };
}

export const emptySeed = (fees: DeliveryFees, over: Partial<FormSeed> = {}): FormSeed => ({
  customerName: '',
  phone: '',
  altPhone: '',
  address: '',
  district: 'dhaka',
  status: 'confirmed',
  assignedToId: '',
  source: 'Phone call',
  payment: 'Cash on delivery',
  items: [],
  delivery: fees.deliveryInsideDhaka,
  discount: 0,
  advance: 0,
  ...over,
});

/** The demo's "Edit order" / "New order" popup. */
export function OrderFormModal({
  number,
  seed,
  detail,
  staff,
  onClose,
  onSaved,
}: {
  /** null = new order */
  number: string | null;
  seed: FormSeed;
  detail?: PanelOrderDetail | null;
  staff: PanelStaff[];
  onClose: () => void;
  onSaved: (number: string) => void;
}) {
  const store = useStoreSettings();
  const fee = { inside: store.deliveryInsideDhaka, outside: store.deliveryOutsideDhaka };
  const toast = useToast();
  const [f, setF] = useState<FormSeed>(seed);
  const [note, setNote] = useState('');
  const [catalog, setCatalog] = useState<PosCatalog | null>(null);
  const [adding, setAdding] = useState('');
  /** the text typed in the "Add a product" search box */
  const [addQuery, setAddQuery] = useState('');
  /** the Bundle & Save offer picked for the product being added ('' = single pieces) */
  const [addingBundle, setAddingBundle] = useState('');
  const [hint, setHint] = useState<CustomerHint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const viewers = useOrderViewers(number);
  /** "Make order" from an incomplete checkout: status, team and source are set automatically. */
  const recovering = !number && !!seed.recoveredFromId;

  useEffect(() => {
    void panelProducts().then((r) => r.ok && setCatalog(r.data));
  }, []);

  // under the phone: blocked / returning / new (demo custHint)
  const phoneOk = /^01\d{9}$/.test(f.phone);
  useEffect(() => {
    if (!phoneOk) return;
    const t = window.setTimeout(() => {
      void customerHint(f.phone, number ?? undefined).then((r) => setHint(r.ok ? r.data : null));
    }, 300);
    return () => window.clearTimeout(t);
  }, [f.phone, phoneOk, number]);

  const set = <K extends keyof FormSeed>(k: K, v: FormSeed[K]) => setF((s) => ({ ...s, [k]: v }));
  const qty = f.items.reduce((n, i) => n + i.quantity, 0);

  const options = useMemo(
    () =>
      (catalog?.products ?? []).flatMap((p): { key: string; label: string; line: FormLine }[] =>
        p.variants.length
          ? p.variants.map((v) => ({
              key: `${p.id}:${v.id}`,
              label: `${p.name} (${v.title}) · ${tk(v.price)}${v.stock <= 0 ? ' (out of stock)' : ''}`,
              line: {
                productId: p.id,
                variantId: v.id,
                name: p.name,
                variantTitle: v.title,
                image: p.image,
                unitPrice: v.price,
                quantity: 1,
                stock: v.stock,
              },
            }))
          : [
              {
                key: `${p.id}:`,
                label: `${p.name} · ${tk(p.price)}${p.stock <= 0 ? ' (out of stock)' : ''}`,
                line: {
                  productId: p.id,
                  variantId: null,
                  name: p.name,
                  variantTitle: null,
                  image: p.image,
                  unitPrice: p.price,
                  quantity: 1,
                  stock: p.stock,
                },
              },
            ],
      ),
    [catalog],
  );
  const stockOf = (l: FormLine) => {
    const p = catalog?.products.find((x) => x.id === l.productId);
    if (!p) return undefined;
    // a product without options keeps its stock on the product (its one hidden variant isn't listed)
    if (!p.variants.length) return p.stock;
    return p.variants.find((v) => v.id === l.variantId)?.stock;
  };

  /** another option of a product with options (each option at most once in the order) */
  const variantsOf = (l: FormLine) =>
    catalog?.products.find((x) => x.id === l.productId)?.variants ?? [];
  const pickVariant = (k: number, variantId: string) => {
    const it = f.items[k];
    const v = it ? variantsOf(it).find((x) => x.id === variantId) : undefined;
    if (!it || !v || v.id === it.variantId) return;
    setItem(k, { variantId: v.id, variantTitle: v.title, unitPrice: v.price });
  };

  /* ---------- Bundle & Save per line (priced by the API like POS: `bundle: true`) ---------- */
  const bundlesOf = (l: FormLine) =>
    catalog?.products.find((x) => x.id === l.productId)?.bundles ?? [];
  const catalogPrice = (l: FormLine) => {
    const p = catalog?.products.find((x) => x.id === l.productId);
    if (!p) return l.unitPrice;
    return l.variantId ? (p.variants.find((v) => v.id === l.variantId)?.price ?? p.price) : p.price;
  };
  // as the API: the biggest offer not above the pieces
  const tierOf = (l: FormLine) =>
    bundlesOf(l)
      .filter((b) => b.quantity <= l.quantity)
      .sort((a, b) => b.quantity - a.quantity)[0];
  const bundleOff = (l: FormLine) => {
    if (typeof l.bundle !== 'number') return 0;
    const t = tierOf(l);
    return t ? bundleDiscount(l.unitPrice, l.quantity, t) : 0;
  };
  // a bundle set above its pieces one by one sells at its own price (as the API)
  const bundleExtra = (l: FormLine) => {
    if (typeof l.bundle !== 'number') return 0;
    const t = tierOf(l);
    return t ? bundleSurcharge(l.unitPrice, l.quantity, t) : 0;
  };
  /** the offer the line's dropdown shows ('' = no bundle) */
  const shownBundle = (l: FormLine) => {
    if (typeof l.bundle === 'number') return String(tierOf(l)?.quantity ?? '');
    if (l.bundle === null) return '';
    const same = bundlesOf(l).find((b) => b.quantity === l.quantity);
    return String(same?.quantity ?? ((l.saved ?? 0) > 0 ? (tierOf(l)?.quantity ?? '') : ''));
  };
  const pickBundle = (k: number, value: string) => {
    const it = f.items[k];
    if (!it) return;
    const b = bundlesOf(it).find((x) => String(x.quantity) === value);
    setF((s) => ({
      ...s,
      // the old bundle saving sat in the discount box; the API prices the new choice itself
      discount: Math.max(0, s.discount - (it.saved ?? 0)),
      items: s.items.map((x, i) =>
        i === k
          ? {
              ...x,
              bundle: b ? b.quantity : null,
              quantity: b ? b.quantity : x.quantity,
              unitPrice: catalogPrice(x),
              saved: 0,
            }
          : x,
      ),
    }));
  };
  const sub = f.items.reduce((n, i) => n + i.unitPrice * i.quantity + bundleExtra(i), 0);
  const bundleSave = f.items.reduce((n, i) => n + bundleOff(i), 0);
  const total = Math.max(0, sub + f.delivery - f.discount - bundleSave);
  const due = Math.max(0, total - f.advance);

  const addLine = () => {
    const opt = options.find((o) => o.key === adding);
    if (!opt) return;
    const b = bundlesOf(opt.line).find((x) => String(x.quantity) === addingBundle);
    setF((s) => {
      const ex = s.items.find(
        (i) => i.productId === opt.line.productId && i.variantId === opt.line.variantId,
      );
      // a bundle picked: the line becomes that offer (its pieces, priced by the API)
      const bundled = b
        ? { bundle: b.quantity, quantity: b.quantity, unitPrice: opt.line.unitPrice, saved: 0 }
        : null;
      return {
        ...s,
        // the line's old bundle saving sat in the discount box; the API prices the offer itself
        discount: bundled && ex ? Math.max(0, s.discount - (ex.saved ?? 0)) : s.discount,
        items: ex
          ? s.items.map((i) =>
              i === ex ? (bundled ? { ...i, ...bundled } : { ...i, quantity: i.quantity + 1 }) : i,
            )
          : [...s.items, bundled ? { ...opt.line, ...bundled } : opt.line],
      };
    });
    setAdding('');
    setAddingBundle('');
    setAddQuery('');
  };
  const addingLine = options.find((o) => o.key === adding)?.line ?? null;

  const save = () => {
    if (!f.customerName.trim() || !phoneOk || !f.address.trim()) {
      toast('Name, a valid 11-digit mobile number and address are required');
      return;
    }
    if (!f.items.length) {
      toast('Add at least one product');
      return;
    }
    setError(null);
    start(async () => {
      const r = await savePanelOrder(number, {
        customerName: f.customerName,
        phone: f.phone,
        altPhone: f.altPhone || null,
        address: f.address,
        district: f.district,
        status: recovering ? 'confirmed' : f.status,
        // recovered orders go to the staff member who makes them (set by the API)
        assignedToId: recovering ? null : f.assignedToId || null,
        source: f.source,
        payment: f.payment,
        items: f.items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
          ...(typeof i.bundle === 'number' ? { bundle: true } : {}),
        })),
        delivery: f.delivery,
        discount: f.discount,
        advance: f.advance,
        note: recovering ? null : note || null,
        recoveredFromId: f.recoveredFromId ?? null,
      });
      if (!r.ok) return setError(r.error);
      toast(number ? `Order #${number} saved` : `Order #${r.data.number} created`);
      onSaved(r.data.number);
    });
  };

  const num = (v: string) => Math.max(0, Math.floor(Number(v.replace(/\D/g, '')) || 0));
  const setItem = (k: number, patch: Partial<FormLine>) =>
    set(
      'items',
      f.items.map((x, i) => (i === k ? { ...x, ...patch } : x)),
    );

  return (
    <Modal
      size="wide"
      title={
        number
          ? `Edit order #${number}`
          : seed.recoveredFromId
            ? 'Recover incomplete checkout'
            : 'New order'
      }
      subtitle={
        detail
          ? `Placed ${clock(detail.createdAt)} · ${detail.source}`
          : 'Fill the customer details and products'
      }
      onClose={onClose}
      footer={
        <>
          {number ? (
            <>
              <a
                href={`/admin/invoice/${number}`}
                target="_blank"
                rel="noopener"
                className="btn ghost"
              >
                <Icon name="print" />
                Invoice
              </a>
              <span style={{ flex: 1 }}></span>
            </>
          ) : null}
          {error ? (
            <span className="small" style={{ color: 'var(--bad)', fontWeight: 600, maxWidth: 420 }}>
              {error}
            </span>
          ) : null}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            {pending ? 'Saving…' : number ? 'Save changes' : 'Create order'}
          </button>
        </>
      }
    >
      {viewers.length ? (
        <div style={{ marginBottom: 14 }}>
          <OrderViewersNotice viewers={viewers} />
        </div>
      ) : null}
      <div className="edit-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel">
            <h4>
              <Icon name="users" />
              Customer
            </h4>
            <div className="grid2">
              <label className="fl">
                Full name
                <input
                  className="inp"
                  value={f.customerName}
                  maxLength={100}
                  onChange={(e) => set('customerName', e.target.value)}
                />
              </label>
              <label className="fl">
                Mobile number
                <input
                  className="inp"
                  value={f.phone}
                  inputMode="numeric"
                  maxLength={11}
                  onChange={(e) => set('phone', e.target.value.replace(/\D/g, ''))}
                />
              </label>
            </div>
            <div className="grid2">
              <label className="fl">
                Alternative number
                <input
                  className="inp"
                  value={f.altPhone}
                  inputMode="numeric"
                  maxLength={11}
                  onChange={(e) => set('altPhone', e.target.value.replace(/\D/g, ''))}
                />
              </label>
              <label className="fl">
                District
                <select
                  className="inp"
                  value={f.district}
                  onChange={(e) =>
                    setF((s) => ({
                      ...s,
                      district: e.target.value,
                      delivery: feeFor(e.target.value, store),
                    }))
                  }
                >
                  {SORTED.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="fl">
              Full address
              <textarea
                className="inp"
                rows={2}
                maxLength={500}
                value={f.address}
                onChange={(e) => set('address', e.target.value)}
              />
            </label>
            <CustomerHintLine phone={f.phone} hint={phoneOk ? hint : null} />
          </div>

          {recovering ? null : (
            <div className="panel">
              <h4>
                <Icon name="bag" />
                Order details
              </h4>
              <div className="grid2">
                <label className="fl">
                  Status
                  <select
                    className="inp"
                    value={f.status}
                    onChange={(e) => set('status', e.target.value as OrderStatusName)}
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {ORDER_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fl">
                  Team
                  <select
                    className="inp"
                    value={f.assignedToId}
                    onChange={(e) => set('assignedToId', e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid2">
                <label className="fl">
                  Order source
                  <select
                    className="inp"
                    value={f.source}
                    onChange={(e) => set('source', e.target.value)}
                  >
                    {ORDER_SOURCES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="fl">
                  Payment
                  <select
                    className="inp"
                    value={f.payment}
                    onChange={(e) => set('payment', e.target.value)}
                  >
                    {[...new Set([f.payment, ...ORDER_PAYMENTS])].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="fl">
                Add a note for the team
                <textarea
                  className="inp"
                  rows={2}
                  maxLength={2000}
                  placeholder="Visible in the Note column"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel">
            <h4>
              <Icon name="box" />
              Products
            </h4>
            <table className="eitems">
              <tbody>
                {f.items.length ? (
                  f.items.map((it, k) => (
                    <tr key={`${it.productId}:${it.variantId ?? ''}`}>
                      <td style={{ width: 40 }}>
                        <div className="thumb">
                          {it.image ? <img src={it.image} alt="" /> : null}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          {it.name}
                          {it.variantTitle ? (
                            <span className="muted"> ({it.variantTitle})</span>
                          ) : null}
                        </div>
                        <div className="small muted">Stock {stockOf(it) ?? '…'}</div>
                        {variantsOf(it).length > 1 ? (
                          <select
                            className="inp"
                            style={{ marginTop: 4, padding: '4px 8px', fontSize: 12 }}
                            aria-label="Variant"
                            value={it.variantId ?? ''}
                            onChange={(e) => pickVariant(k, e.target.value)}
                          >
                            {variantsOf(it).some((v) => v.id === it.variantId) ? null : (
                              <option value={it.variantId ?? ''}>
                                {it.variantTitle ?? 'Choose an option'}
                              </option>
                            )}
                            {variantsOf(it).map((v) => (
                              <option
                                key={v.id}
                                value={v.id}
                                disabled={f.items.some(
                                  (x, i) =>
                                    i !== k && x.productId === it.productId && x.variantId === v.id,
                                )}
                              >
                                {v.title} · {tk(v.price)}
                                {v.stock <= 0 ? ' (out of stock)' : ''}
                              </option>
                            ))}
                          </select>
                        ) : null}
                        {bundlesOf(it).length ? (
                          <select
                            className="inp"
                            style={{ marginTop: 4, padding: '4px 8px', fontSize: 12 }}
                            aria-label="Bundle offer"
                            value={shownBundle(it)}
                            onChange={(e) => pickBundle(k, e.target.value)}
                          >
                            <option value="">No bundle</option>
                            {bundlesOf(it).map((b) => {
                              const cp = catalogPrice(it);
                              return (
                                <option key={b.quantity} value={String(b.quantity)}>
                                  {b.title} · {tk(bundleTotal(cp, b.quantity, b))}
                                </option>
                              );
                            })}
                          </select>
                        ) : null}
                      </td>
                      <td>
                        <input
                          className="inp num"
                          style={{ width: 84, padding: '5px 8px' }}
                          inputMode="numeric"
                          aria-label="Unit price"
                          title={
                            typeof it.bundle === 'number' ? 'Priced by the bundle offer' : undefined
                          }
                          disabled={typeof it.bundle === 'number'}
                          value={it.unitPrice}
                          onChange={(e) => setItem(k, { unitPrice: num(e.target.value) })}
                        />
                      </td>
                      <td>
                        <div className="qty">
                          <button
                            type="button"
                            aria-label="Less"
                            onClick={() => setItem(k, { quantity: Math.max(1, it.quantity - 1) })}
                          >
                            −
                          </button>
                          <span>{it.quantity}</span>
                          <button
                            type="button"
                            aria-label="More"
                            onClick={() => setItem(k, { quantity: Math.min(100, it.quantity + 1) })}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td
                        className="num"
                        style={{ textAlign: 'right', fontWeight: 700, minWidth: 70 }}
                      >
                        {tk(it.unitPrice * it.quantity + bundleExtra(it) - bundleOff(it))}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="ibtn sm red"
                          aria-label="Remove"
                          onClick={() =>
                            set(
                              'items',
                              f.items.filter((_, i) => i !== k),
                            )
                          }
                        >
                          <Icon name="x" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="muted small" style={{ padding: '14px 4px' }}>
                      No products yet. Add one below.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="row">
              <ProductSearch
                options={options}
                loading={!catalog}
                query={addQuery}
                picked={adding}
                onQuery={(q) => {
                  setAddQuery(q);
                  setAdding('');
                  setAddingBundle('');
                }}
                onPick={(o) => {
                  setAddQuery(o.label);
                  setAdding(o.key);
                  setAddingBundle('');
                }}
              />
              {addingLine && bundlesOf(addingLine).length ? (
                <select
                  className="inp"
                  style={{ maxWidth: 190 }}
                  aria-label="Bundle offer for the product being added"
                  value={addingBundle}
                  onChange={(e) => setAddingBundle(e.target.value)}
                >
                  <option value="">No bundle (1 piece)</option>
                  {bundlesOf(addingLine).map((b) => {
                    const cp = addingLine.unitPrice;
                    return (
                      <option key={b.quantity} value={String(b.quantity)}>
                        {b.title} · {tk(bundleTotal(cp, b.quantity, b))}
                      </option>
                    );
                  })}
                </select>
              ) : null}
              <button type="button" className="btn" disabled={!adding} onClick={addLine}>
                <Icon name="plus" />
                Add
              </button>
            </div>
          </div>

          <div className="panel">
            <h4>
              <Icon name="cash" />
              Payment summary
            </h4>
            {detail?.paymentStatus ? (
              <div style={{ marginBottom: 12 }}>
                <PaymentLine o={detail} />
              </div>
            ) : null}
            <div className="sum">
              <div>
                <span>Subtotal ({qty} items)</span>
                <b className="num">{tk(sub)}</b>
              </div>
              <div>
                <span>
                  Delivery{' '}
                  <span className="seg" style={{ marginLeft: 6 }}>
                    {(['inside', 'outside'] as const).map((z) => (
                      <button
                        key={z}
                        type="button"
                        className={f.delivery === fee[z] ? 'on' : ''}
                        onClick={() => set('delivery', fee[z])}
                      >
                        {z === 'inside' ? 'Inside Dhaka' : 'Outside'}
                      </button>
                    ))}
                  </span>
                </span>
                <input
                  className="inp num"
                  inputMode="numeric"
                  aria-label="Delivery charge"
                  value={f.delivery}
                  onChange={(e) => set('delivery', num(e.target.value))}
                />
              </div>
              {bundleSave ? (
                <div>
                  <span>Bundle discount</span>
                  <b className="num">−{tk(bundleSave)}</b>
                </div>
              ) : null}
              <div>
                <span>Discount</span>
                <input
                  className="inp num"
                  inputMode="numeric"
                  aria-label="Discount"
                  value={f.discount}
                  onChange={(e) => set('discount', num(e.target.value))}
                />
              </div>
              <div>
                <span>Advance paid</span>
                <input
                  className="inp num"
                  inputMode="numeric"
                  aria-label="Advance"
                  value={f.advance}
                  onChange={(e) => set('advance', num(e.target.value))}
                />
              </div>
              <div className="tot">
                <span>Total</span>
                <span className="num">{tk(total)}</span>
              </div>
              <div style={{ color: 'var(--brand-deep)', fontWeight: 700 }}>
                <span>Cash to collect (COD)</span>
                <span className="num">{tk(due)}</span>
              </div>
            </div>
          </div>

          {detail?.events.length ? (
            <div className="panel">
              <h4>
                <Icon name="hist" />
                Activity
              </h4>
              <div className="timeline">
                {detail.events.map((e, i) => (
                  <div key={i}>
                    <i></i>
                    <span>
                      {e.text}
                      <br />
                      <span className="muted small">{clock(e.at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

/** Demo custHint: blocked / returning customer (open orders) / new customer. */
export function CustomerHintLine({ phone, hint }: { phone: string; hint: CustomerHint | null }) {
  if (phone && !/^01\d{9}$/.test(phone)) {
    return (
      <div className="cust-hint" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
        <Icon name="alert" />
        Mobile number should be 11 digits and start with 01.
      </div>
    );
  }
  if (!hint) return null;
  if (hint.blocked) {
    return (
      <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
        <Icon name="ban" />
        <span>
          <b>This number is blocked.</b> {hint.blocked.reason}
        </span>
      </div>
    );
  }
  const oldSite = hint.oldSite ?? 0;
  if (hint.previous || oldSite) {
    return (
      <div className="cust-hint" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
        <Icon name="hist" />
        <span>
          <b>
            Returning customer · {hint.previous + oldSite} previous orders
            {oldSite ? ` (${oldSite} on the old website)` : ''}.
          </b>
          {hint.openOrders.length ? (
            <>
              <br />
              <span style={{ color: 'var(--warn)' }}>
                {hint.openOrders.length} still open:{' '}
                {hint.openOrders.map((n) => `#${n}`).join(', ')}. Check for duplicate.
              </span>
            </>
          ) : null}
        </span>
      </div>
    );
  }
  return (
    <div className="cust-hint" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
      <Icon name="users" />
      New customer. No earlier orders with this number.
    </div>
  );
}

type AddOption = { key: string; label: string; line: FormLine };

/**
 * "Add a product": type part of the name or option (every word must match, any order); up to 50
 * matches show under the box. Click or Enter picks one; the bundle and Add buttons stay as before.
 */
function ProductSearch({
  options,
  loading,
  query,
  picked,
  onQuery,
  onPick,
}: {
  options: AddOption[];
  loading: boolean;
  query: string;
  picked: string;
  onQuery: (q: string) => void;
  onPick: (o: AddOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const words = picked ? [] : query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (
    words.length
      ? options.filter((o) => {
          const l = o.label.toLowerCase();
          return words.every((w) => l.includes(w));
        })
      : options
  ).slice(0, 50);
  const show = open && !loading && !picked;
  const choose = (o: AddOption) => {
    onPick(o);
    setOpen(false);
  };

  return (
    <div className="search has-x pick">
      <Icon name="search" />
      <input
        type="search"
        className="inp"
        aria-label="Add a product"
        placeholder={loading ? 'Loading products…' : 'Search a product to add…'}
        autoComplete="off"
        role="combobox"
        aria-expanded={show}
        aria-controls="add-product-list"
        value={query}
        disabled={loading}
        onChange={(e) => {
          onQuery(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // let a click on the list land before it closes
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setAt((i) => Math.min(i + 1, hits.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const o = hits[at];
            if (show && o) choose(o);
          } else if (e.key === 'Escape' && show) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      <button
        type="button"
        className="search-x"
        aria-label="Clear search"
        title="Clear search"
        hidden={!query}
        onClick={() => {
          onQuery('');
          setOpen(true);
        }}
      >
        <Icon name="x" />
      </button>
      {show ? (
        <ul id="add-product-list" className="pick-list" role="listbox">
          {hits.length ? (
            hits.map((o, i) => (
              <li
                key={o.key}
                role="option"
                aria-selected={i === at}
                className={[i === at ? 'on' : '', (o.line.stock ?? 1) <= 0 ? 'out' : '']
                  .filter(Boolean)
                  .join(' ')}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setAt(i)}
                onClick={() => choose(o)}
              >
                {o.line.image ? <img src={o.line.image} alt="" /> : <span className="ph" />}
                <span>{o.label}</span>
              </li>
            ))
          ) : (
            <li className="empty">No product matches “{query}”</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
