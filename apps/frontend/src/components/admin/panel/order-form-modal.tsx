'use client';

import {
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
  const sub = f.items.reduce((n, i) => n + i.unitPrice * i.quantity, 0);
  const total = Math.max(0, sub + f.delivery - f.discount);
  const due = Math.max(0, total - f.advance);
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
    return l.variantId ? p?.variants.find((v) => v.id === l.variantId)?.stock : p?.stock;
  };

  const addLine = () => {
    const opt = options.find((o) => o.key === adding);
    if (!opt) return;
    setF((s) => {
      const ex = s.items.find(
        (i) => i.productId === opt.line.productId && i.variantId === opt.line.variantId,
      );
      return {
        ...s,
        items: ex
          ? s.items.map((i) => (i === ex ? { ...i, quantity: i.quantity + 1 } : i))
          : [...s.items, opt.line],
      };
    });
    setAdding('');
  };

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
                      </td>
                      <td>
                        <input
                          className="inp num"
                          style={{ width: 84, padding: '5px 8px' }}
                          inputMode="numeric"
                          aria-label="Unit price"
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
                        {tk(it.unitPrice * it.quantity)}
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
              <select
                className="inp"
                aria-label="Add a product"
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
              >
                <option value="">{catalog ? 'Add a product…' : 'Loading products…'}</option>
                {options.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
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
  if (hint.previous) {
    return (
      <div className="cust-hint" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
        <Icon name="hist" />
        <span>
          <b>Returning customer · {hint.previous} previous orders.</b>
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
