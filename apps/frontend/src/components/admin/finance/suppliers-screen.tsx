'use client';

import {
  type AccountsPlan,
  type MoneyAccount,
  PRICE_NOTE_MAX,
  type SupplierDetail,
  type SupplierInput,
  type SupplierProduct,
  type SupplierRow,
  type SuppliersPage,
  priceBookKey,
  supplierPriceBook,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import {
  deletePurchase,
  deleteSupplier,
  deleteSupplierPayment,
  paySupplier,
  savePriceNotes,
  savePurchase,
  saveSupplier,
  supplierDetail,
} from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '../demo-icon';
import { fmtPhone, Modal, tk, ToastProvider, useToast } from '../panel/panel-ui';
import { DelAsk, PersonPhoto, PhotoPick, useBalanceGuard, useLockGuard } from './ac-extras';

/** "12 Dec" (demo fmtDs) */
const dd = (day: string | null) =>
  day
    ? new Date(`${day}T12:00:00+06:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Dhaka',
      })
    : '—';
/** "12 Dec 2026" (demo fmtD) */
const dl = (day: string) =>
  new Date(`${day}T12:00:00+06:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Dhaka',
  });
const num = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
const plN = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const webHref = (w: string) => `https://${w.replace(/^https?:\/\//, '')}`;
const waHref = (w: string) => `https://wa.me/88${w.replace(/\D/g, '').replace(/^88/, '')}`;

function ErrorBox({ error }: { error: string | null }) {
  return error ? (
    <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
      <Icon name="alert" />
      <span>{error}</span>
    </div>
  ) : null;
}

function Thumb({ p }: { p: { name: string; image: string | null } }) {
  return (
    <span className="thumb" style={{ width: 26, height: 26, overflow: 'hidden' }} title={p.name}>
      {p.image ? <img className="pi-photo" src={p.image} alt="" /> : null}
    </span>
  );
}

export function SuppliersScreen(props: {
  page: SuppliersPage;
  products: SupplierProduct[];
  accounts: MoneyAccount[];
  today: string;
  plan: AccountsPlan;
  manage: boolean;
  openBuy: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

type Dialog =
  | { kind: 'supplier'; row: SupplierRow | null }
  | { kind: 'buy'; supplierId: string | null }
  | { kind: 'pay'; row: SupplierRow }
  | { kind: 'detail'; detail: SupplierDetail }
  | { kind: 'delBuy'; buy: SuppliersPage['purchases'][number] }
  | null;

/** Accounts → Suppliers (client's Accounts demo acSuppliers). */
function Screen({
  page,
  products,
  accounts,
  today,
  plan,
  manage,
  openBuy,
}: {
  page: SuppliersPage;
  products: SupplierProduct[];
  accounts: MoneyAccount[];
  today: string;
  plan: AccountsPlan;
  manage: boolean;
  openBuy: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(
    openBuy && manage && page.suppliers.length ? { kind: 'buy', supplierId: null } : null,
  );
  const [q, setQ] = useState('');
  const lock = useLockGuard(today, plan);
  const S = page.suppliers;
  const active = accounts.filter((a) => a.isActive);
  const done = (msg: string) => {
    setDialog(null);
    toast(msg);
    router.refresh();
  };
  const open = (id: string) =>
    start(async () => {
      const r = await supplierDetail(id);
      if (!r.ok) return toast(r.error);
      setDialog({ kind: 'detail', detail: r.data });
    });
  const buy = (supplierId: string | null) =>
    S.length
      ? setDialog({ kind: 'buy', supplierId })
      : (setDialog({ kind: 'supplier', row: null }), toast('Add a supplier first'));

  const words = q.trim().toLowerCase();
  // newest purchase first (demo order)
  const rows = S.filter(
    (s) => !words || `${s.name} ${s.phone ?? ''} ${s.address ?? ''}`.toLowerCase().includes(words),
  ).sort((a, b) => (b.lastPurchase ?? '').localeCompare(a.lastPurchase ?? ''));
  const right = { textAlign: 'right' } as const;
  const monthName = new Date(`${today}T12:00:00+06:00`).toLocaleDateString('en-GB', {
    month: 'long',
    timeZone: 'Asia/Dhaka',
  });

  return (
    <div className="ac-page">
      <div className="ac-top">
        <div>
          <h2 className="dash-h">Suppliers</h2>
          <div className="small muted">
            {S.length} suppliers · bought {tk(page.month.bought)} in {monthName} (
            {plN(page.month.purchases, 'purchase', 'purchases')}) · always paid in full
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <input
            className="inp sm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. Islampur or 0171"
            aria-label="Search suppliers"
            style={{ width: 200 }}
          />
          {manage ? (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => setDialog({ kind: 'supplier', row: null })}
              >
                <Icon name="plus" />
                Add supplier
              </button>
              <button type="button" className="btn primary" onClick={() => buy(null)}>
                <Icon name="box" />
                Product purchase
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="card dc" style={{ padding: 0 }}>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Contact</th>
                <th>Products</th>
                <th style={right}>This month</th>
                <th style={right}>All time</th>
                <th>Last bought</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="row" style={{ gap: 10 }}>
                        <PersonPhoto name={s.name} photo={s.photo} size={34} />
                        <div style={{ minWidth: 0 }}>
                          <button type="button" className="linkname" onClick={() => open(s.id)}>
                            {s.name}
                          </button>
                          <div className="small muted ell" style={{ maxWidth: 220 }}>
                            {s.address ?? ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="sp-ct">
                        {s.phone ? (
                          <a href={`tel:${s.phone}`} title="Call">
                            <Icon name="phone" />
                            {fmtPhone(s.phone)}
                          </a>
                        ) : null}
                        {s.whatsapp ? (
                          <a
                            href={waHref(s.whatsapp)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="WhatsApp"
                          >
                            <Icon name="wa" />
                          </a>
                        ) : null}
                        {s.website ? (
                          <a
                            href={webHref(s.website)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={s.website}
                          >
                            <Icon name="globe" />
                          </a>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className="sup-pr" style={{ minHeight: 0 }}>
                        {s.products.slice(0, 5).map((p) => (
                          <Thumb key={p.id} p={p} />
                        ))}
                        {s.products.length > 5 ? (
                          <span className="small muted">+{s.products.length - 5}</span>
                        ) : null}
                        {s.products.length ? null : <span className="small muted">—</span>}
                      </div>
                    </td>
                    <td className="num" style={right}>
                      {s.monthBought ? tk(s.monthBought) : <span className="muted">—</span>}
                    </td>
                    <td className="num" style={right}>
                      <b>{tk(s.bought)}</b>
                      {s.due ? (
                        <div className="small" style={{ color: 'var(--bad)', fontWeight: 600 }}>
                          {tk(s.due)} due
                        </div>
                      ) : null}
                    </td>
                    <td className="small muted">{dd(s.lastPurchase)}</td>
                    <td>
                      {manage ? (
                        <div className="acts" style={{ justifyContent: 'flex-end' }}>
                          {s.due ? (
                            // dues are left only by purchases saved before "always paid in full"
                            <button
                              type="button"
                              className="btn sm dark-b"
                              onClick={() => setDialog({ kind: 'pay', row: s })}
                            >
                              Pay {tk(s.due)}
                            </button>
                          ) : null}
                          <button type="button" className="btn sm" onClick={() => buy(s.id)}>
                            <Icon name="box" />
                            Purchase
                          </button>
                          <button
                            type="button"
                            className="ibtn sm"
                            aria-label="Edit"
                            onClick={() => setDialog({ kind: 'supplier', row: s })}
                          >
                            <Icon name="edit" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty">
                      {S.length
                        ? 'No supplier matches that search'
                        : 'No suppliers yet · click Add supplier at the top'}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card dc" style={{ padding: 0 }}>
        <div className="dc-h" style={{ padding: '16px 18px 0' }}>
          <h3>Recent purchases</h3>
          <span className="small muted">For your own records · not linked to website stock</span>
        </div>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Date</th>
                <th>Supplier</th>
                <th>Products</th>
                <th>Paid from</th>
                <th style={right}>Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {page.purchases.length ? (
                page.purchases.map((b) => (
                  <tr key={b.id}>
                    <td className="small">{dd(b.date)}</td>
                    <td className="small">
                      <b>{b.supplier.name}</b>
                    </td>
                    <td className="small">
                      {b.items.map((i, k) => (
                        <span key={k}>
                          {k ? <br /> : null}
                          {i.name}{' '}
                          <span className="muted">
                            {i.quantity ? `× ${i.quantity} · ` : ''}
                            {tk(i.total)}
                          </span>
                        </span>
                      ))}
                      {b.note ? <div className="muted">{b.note}</div> : null}
                    </td>
                    <td className="small">{b.account ?? '—'}</td>
                    <td className="num" style={right}>
                      <b>{tk(b.total)}</b>
                    </td>
                    <td>
                      {manage ? (
                        <button
                          type="button"
                          className="ibtn sm red"
                          aria-label="Delete purchase"
                          onClick={() =>
                            lock.guard(b.date, () => setDialog({ kind: 'delBuy', buy: b }))
                          }
                        >
                          <Icon name="trash" />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">No purchases yet</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog?.kind === 'supplier' ? (
        <SupplierModal
          row={dialog.row}
          products={products}
          onClose={() => setDialog(null)}
          onDone={(msg) => done(msg)}
        />
      ) : null}
      {dialog?.kind === 'buy' ? (
        <PurchaseModal
          suppliers={S}
          supplierId={dialog.supplierId ?? S[0]?.id ?? ''}
          products={products}
          recent={page.purchases}
          accounts={active}
          today={today}
          lockGuard={lock.guard}
          onClose={() => setDialog(null)}
          onDone={(msg) => done(msg)}
        />
      ) : null}
      {dialog?.kind === 'pay' ? (
        <PayModal
          row={dialog.row}
          accounts={active}
          today={today}
          onClose={() => setDialog(null)}
          onDone={(amount) => done(`${tk(amount)} paid to ${dialog.row.name}`)}
        />
      ) : null}
      {dialog?.kind === 'detail' ? (
        <DetailModal
          d={dialog.detail}
          manage={manage}
          lockGuard={lock.guard}
          onClose={() => setDialog(null)}
          onEdit={() => setDialog({ kind: 'supplier', row: dialog.detail })}
          onBuy={() => setDialog({ kind: 'buy', supplierId: dialog.detail.id })}
          onChanged={(msg) => done(msg)}
        />
      ) : null}
      {dialog?.kind === 'delBuy' ? (
        <DelAsk
          title="Delete this purchase?"
          text="Its payment is removed too, so the account balance goes back up."
          rows={[
            ['Supplier', dialog.buy.supplier.name],
            ['Date', dl(dialog.buy.date)],
            ['Products', dialog.buy.items.map((i) => i.name).join(', ') || '—'],
            ['Total', tk(dialog.buy.total)],
          ]}
          button="Delete purchase"
          onClose={() => setDialog(null)}
          run={async () => {
            const r = await deletePurchase(dialog.buy.id);
            if (!r.ok) return r.error;
            done('Purchase deleted');
            return null;
          }}
        />
      ) : null}
      {lock.warn}
    </div>
  );
}

/** Add / edit supplier (demo openAcSup). */
function SupplierModal({
  row,
  products,
  onClose,
  onDone,
}: {
  row: SupplierRow | null;
  products: SupplierProduct[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [f, setF] = useState<SupplierInput & { productIds: string[] }>({
    name: row?.name ?? '',
    phone: row?.phone ?? '',
    address: row?.address ?? '',
    note: row?.note ?? '',
    whatsapp: row?.whatsapp ?? '',
    website: row?.website ?? '',
    photo: row?.photo ?? null,
    productIds: row?.productIds ?? [],
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const toast = useToast();
  const set = (k: keyof SupplierInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  const pick = (id: string) =>
    setF({
      ...f,
      productIds: f.productIds.includes(id)
        ? f.productIds.filter((x) => x !== id)
        : [...f.productIds, id],
    });
  const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '') || null;

  if (asking && row)
    return (
      <DelAsk
        title="Delete this supplier?"
        text={
          <>
            <b>{row.name}</b> and their price notes will be removed.
          </>
        }
        button="Delete supplier"
        onClose={() => setAsking(false)}
        run={async () => {
          const r = await deleteSupplier(row.id);
          if (!r.ok) return r.error;
          onDone('Supplier deleted');
          return null;
        }}
      />
    );

  return (
    <Modal
      title={row ? 'Edit supplier' : 'Add supplier'}
      subtitle="Someone you buy products from"
      size="mid"
      onClose={onClose}
      footer={
        <>
          {row ? (
            <>
              <button
                type="button"
                className="btn ghost red-t"
                onClick={() =>
                  row.bought
                    ? toast('This supplier has purchases. Delete those first.')
                    : setAsking(true)
                }
              >
                Delete
              </button>
              <span style={{ flex: 1 }}></span>
            </>
          ) : null}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending}
            onClick={() => {
              const name = f.name.trim();
              if (!name) return setError('Type the supplier name');
              start(async () => {
                const r = await saveSupplier(row?.id ?? null, {
                  ...f,
                  name,
                  phone: digits(f.phone),
                  whatsapp: digits(f.whatsapp),
                });
                if (!r.ok) return setError(r.error);
                onDone(`${name} saved`);
              });
            }}
          >
            <Icon name="check" />
            Save
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ErrorBox error={error} />
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          <PersonPhoto name={f.name || 'S'} photo={f.photo} size={64} />
          <div className="row" style={{ gap: 6 }}>
            <PhotoPick
              label={row?.photo ? 'Change photo' : 'Add photo or logo'}
              onPicked={(path) => setF({ ...f, photo: path })}
              onError={setError}
            />
          </div>
        </div>
        <div className="grid2">
          <label className="fl">
            Supplier name *
            <input
              className="inp"
              maxLength={100}
              value={f.name}
              placeholder="e.g. Chawkbazar Kitchen House"
              onChange={set('name')}
            />
          </label>
          <label className="fl">
            Website
            <input
              className="inp"
              maxLength={200}
              value={f.website ?? ''}
              placeholder="e.g. skybuybd.com"
              onChange={set('website')}
            />
          </label>
        </div>
        <div className="grid2">
          <label className="fl">
            Phone
            <input
              className="inp"
              inputMode="numeric"
              maxLength={11}
              value={f.phone ?? ''}
              placeholder="e.g. 01712345678"
              onChange={set('phone')}
            />
          </label>
          <label className="fl">
            WhatsApp
            <input
              className="inp"
              inputMode="numeric"
              maxLength={11}
              value={f.whatsapp ?? ''}
              placeholder="e.g. 01712345678"
              onChange={set('whatsapp')}
            />
          </label>
        </div>
        <label className="fl">
          Address
          <input
            className="inp"
            maxLength={200}
            value={f.address ?? ''}
            placeholder="e.g. Chawkbazar, Dhaka"
            onChange={set('address')}
          />
        </label>
        <div className="fl">
          <span>
            Products they supply <small className="muted">· {f.productIds.length} picked</small>
          </span>
          <div className="dr-list" style={{ maxHeight: 190 }}>
            {products.map((p) => {
              const on = f.productIds.includes(p.id);
              return (
                <label key={p.id} className={`dr-pick ${on ? 'on' : ''}`}>
                  <input type="checkbox" checked={on} onChange={() => pick(p.id)} />
                  <Thumb p={p} />
                  <span className="ell" style={{ flex: 1 }}>
                    {p.name}
                  </span>
                  <span className="small muted num">cost {tk(p.cost ?? 0)}</span>
                </label>
              );
            })}
          </div>
        </div>
        <label className="fl">
          Note
          <input
            className="inp"
            maxLength={200}
            value={f.note ?? ''}
            placeholder="e.g. Delivers in 2 days, cash only"
            onChange={set('note')}
          />
        </label>
      </div>
    </Modal>
  );
}

interface Line {
  key: number;
  name: string;
  quantity: string;
  total: string;
}

/** Product purchase (demo openAcBuy): any names, optional pieces, line totals, paid in full. */
function PurchaseModal({
  suppliers,
  supplierId,
  products,
  recent,
  accounts,
  today,
  lockGuard,
  onClose,
  onDone,
}: {
  suppliers: SupplierRow[];
  supplierId: string;
  products: SupplierProduct[];
  recent: SuppliersPage['purchases'];
  accounts: MoneyAccount[];
  today: string;
  lockGuard: (date: string, run: () => void) => void;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const toast = useToast();
  const [sid, setSid] = useState(supplierId);
  const [date, setDate] = useState(today);
  const [lines, setLines] = useState<Line[]>([{ key: 0, name: '', quantity: '', total: '' }]);
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.kind === 'bank')?.id ?? accounts[0]?.id ?? '',
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [detail, setDetail] = useState<SupplierDetail | null>(null);
  const total = lines.reduce((n, l) => n + num(l.total), 0);
  const account = accounts.find((a) => a.id === accountId);
  const low = useBalanceGuard(account, total);

  // the supplier's price book for the "Last time" line under each product
  useEffect(() => {
    let live = true;
    void supplierDetail(sid).then((r) => {
      if (live) setDetail(r.ok ? r.data : null);
    });
    return () => {
      live = false;
    };
  }, [sid]);
  const book = detail?.id === sid ? supplierPriceBook(detail.purchases) : [];
  const notes = detail?.id === sid ? detail.priceNotes : {};

  const supplier = suppliers.find((s) => s.id === sid);
  const mine = products.filter((p) => supplier?.productIds.includes(p.id));
  const rest = products.filter((p) => !supplier?.productIds.includes(p.id));
  const free = [
    ...new Set(
      [...(detail?.purchases ?? []), ...recent].flatMap((b) =>
        b.items.filter((i) => !i.productId && i.name).map((i) => i.name),
      ),
    ),
  ];
  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const save = () => {
    const items = lines
      .map((l) => ({ name: l.name.trim(), quantity: num(l.quantity), total: num(l.total) }))
      .filter((i) => i.name && i.total > 0);
    if (!items.length) return toast('Type a product name and its total price');
    if (!accountId) return setError('Choose the account it was paid from.');
    setError(null);
    lockGuard(date, () => {
      if (low.stop()) return;
      start(async () => {
        const r = await savePurchase({
          supplierId: sid,
          date: date || today,
          items,
          accountId,
          note: note.trim() || null,
        });
        if (!r.ok) return setError(r.error);
        onDone(
          `Purchase saved · ${tk(items.reduce((n, i) => n + i.total, 0))} from ${account?.name ?? ''}`,
        );
      });
    });
  };

  return (
    <Modal
      title="Product purchase"
      subtitle="A record of what you bought · website stock is not changed"
      size="mid"
      onClose={onClose}
      footer={
        <>
          <div className="small">
            Total{' '}
            <b className="num" style={{ fontSize: 16, color: 'var(--ink)' }}>
              {tk(total)}
            </b>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn primary ${low.on ? 'warn-b' : ''}`}
            disabled={pending}
            onClick={save}
          >
            <Icon name={low.on ? 'alert' : 'check'} />
            {low.on ? 'Save anyway' : 'Save purchase'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ErrorBox error={error} />
        <div className="grid2">
          <label className="fl">
            Supplier
            <select className="inp" value={sid} onChange={(e) => setSid(e.target.value)}>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="fl">
            Date
            <input
              className="inp"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        <div className="panel" style={{ gap: 8 }}>
          <h4>
            <Icon name="box" />
            Products
          </h4>
          <div className="by-row by-hd">
            <span>Product name</span>
            <span>
              Pieces <small>(optional)</small>
            </span>
            <span>Total price ৳</span>
            <span></span>
          </div>
          <div id="byItems2">
            <datalist id="byList2">
              {[...mine, ...rest].map((p) => (
                <option key={p.id} value={p.name} />
              ))}
              {free.map((n) => (
                <option key={`f:${n}`} value={n} />
              ))}
            </datalist>
            {lines.map((l) => {
              const last = l.name.trim() ? lastPriceText(book, notes, l.name) : null;
              return (
                <div className="by-row" key={l.key}>
                  <input
                    className="inp"
                    list="byList2"
                    maxLength={255}
                    value={l.name}
                    placeholder="e.g. Silicone Kitchen Mat or any name"
                    aria-label="Product name"
                    autoComplete="off"
                    onChange={(e) => setLine(l.key, { name: e.target.value })}
                  />
                  <input
                    className="inp num"
                    inputMode="numeric"
                    value={l.quantity}
                    placeholder="e.g. 20"
                    aria-label="Pieces"
                    onChange={(e) =>
                      setLine(l.key, { quantity: e.target.value.replace(/\D/g, '') })
                    }
                  />
                  <input
                    className="inp num"
                    inputMode="numeric"
                    value={l.total}
                    placeholder="e.g. 3000"
                    aria-label="Total price"
                    onChange={(e) => setLine(l.key, { total: e.target.value.replace(/\D/g, '') })}
                  />
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      className="ibtn sm red"
                      aria-label="Remove"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <Icon name="x" />
                    </button>
                  ) : (
                    <span></span>
                  )}
                  <small className="by-last">
                    {last ? (
                      <>
                        Last time:{' '}
                        {last.price != null ? (
                          <>
                            <b>{tk(last.price)}</b>/piece
                          </>
                        ) : (
                          <>
                            <b>{tk(last.total)}</b> total
                          </>
                        )}
                        {last.quantity ? ` × ${last.quantity}` : ''} on {last.date}
                        {last.note ? (
                          <>
                            {' · '}
                            <em>{last.note}</em>
                          </>
                        ) : null}
                      </>
                    ) : null}
                  </small>
                </div>
              );
            })}
            <small className="muted">
              Pick a product from the list or type any name, even one that isn&apos;t on the
              website.
            </small>
          </div>
          <button
            type="button"
            className="btn sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() =>
              setLines((ls) => [
                ...ls,
                { key: Math.max(...ls.map((x) => x.key)) + 1, name: '', quantity: '', total: '' },
              ])
            }
          >
            <Icon name="plus" />
            Add another product
          </button>
        </div>
        <label className="fl">
          Paid in full from
          <select className="inp" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        {low.warning}
        <label className="fl">
          Note
          <input
            className="inp"
            maxLength={200}
            value={note}
            placeholder="e.g. Cargo from China, lot 12"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}

/** Pays what an older purchase left due (purchases are now always paid in full). */
function PayModal({
  row,
  accounts,
  today,
  onClose,
  onDone,
}: {
  row: SupplierRow;
  accounts: MoneyAccount[];
  today: string;
  onClose: () => void;
  onDone: (amount: number) => void;
}) {
  const [amount, setAmount] = useState(String(row.due));
  const [date, setDate] = useState(today);
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.kind === 'bank')?.id ?? accounts[0]?.id ?? '',
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const low = useBalanceGuard(
    accounts.find((a) => a.id === accountId),
    num(amount),
  );
  return (
    <Modal
      title={`Pay ${row.name}`}
      subtitle={`You owe ${tk(row.due)}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn primary ${low.on ? 'warn-b' : ''}`}
            disabled={pending}
            onClick={() => {
              const a = num(amount);
              if (!a) return setError('Type the amount.');
              setError(null);
              if (low.stop()) return;
              start(async () => {
                const r = await paySupplier(row.id, {
                  amount: a,
                  date,
                  accountId,
                  note: note.trim() || null,
                });
                if (!r.ok) return setError(r.error);
                onDone(a);
              });
            }}
          >
            <Icon name={low.on ? 'alert' : 'check'} />
            {low.on ? 'Save anyway' : 'Pay supplier'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ErrorBox error={error} />
        <div className="grid2">
          <label className="fl">
            Amount ৳
            <input
              className="inp num"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="fl">
            Date
            <input
              className="inp"
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        <div className="grid2">
          <label className="fl">
            Paid from
            <select
              className="inp"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="fl">
            Note
            <input
              className="inp"
              maxLength={200}
              value={note}
              placeholder="Optional"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>
        {low.warning}
      </div>
    </Modal>
  );
}

/** A supplier's window (demo openAcSupView): contacts, note, price book and purchases. */
function DetailModal({
  d,
  manage,
  lockGuard,
  onClose,
  onEdit,
  onBuy,
  onChanged,
}: {
  d: SupplierDetail;
  manage: boolean;
  /** opens the "month is locked" pop-up instead of running the action */
  lockGuard: (date: string, run: () => void) => void;
  onClose: () => void;
  onEdit: () => void;
  onBuy: () => void;
  onChanged: (msg: string) => void;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<'prices' | 'hist'>('prices');
  const book = supplierPriceBook(d.purchases);
  const [notes, setNotes] = useState<Record<string, string>>(d.priceNotes);
  const [note, setNote] = useState(d.note ?? '');
  const all = d.purchases.reduce((n, p) => n + p.total, 0);
  const save = () =>
    start(async () => {
      const r = await savePriceNotes(d.id, notes, note);
      if (!r.ok) return toast(r.error);
      onChanged('Supplier notes saved');
    });
  return (
    <Modal
      title={d.name}
      subtitle={`${d.purchases.length} purchases · ${tk(all)} in total`}
      size="mid"
      onClose={onClose}
      footer={
        <>
          {manage ? (
            <button type="button" className="btn" style={{ marginRight: 'auto' }} onClick={onBuy}>
              <Icon name="box" />
              New purchase
            </button>
          ) : null}
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          {manage ? (
            <button type="button" className="btn primary" disabled={pending} onClick={save}>
              <Icon name="check" />
              Save
            </button>
          ) : null}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="sv-top">
          <PersonPhoto name={d.name} photo={d.photo} size={48} />
          <div className="sv-c">
            {d.phone ? (
              <a href={`tel:${d.phone}`}>
                <Icon name="phone" />
                {fmtPhone(d.phone)}
              </a>
            ) : null}
            {d.whatsapp ? (
              <a href={waHref(d.whatsapp)} target="_blank" rel="noopener noreferrer">
                <Icon name="wa" />
                WhatsApp
              </a>
            ) : null}
            {d.address ? (
              <span>
                <Icon name="pin" />
                {d.address}
              </span>
            ) : null}
          </div>
          {manage ? (
            <button type="button" className="btn sm" onClick={onEdit}>
              <Icon name="edit" />
              Edit
            </button>
          ) : null}
        </div>
        <label className="fl">
          Note about this supplier
          <textarea
            className="inp"
            rows={2}
            maxLength={200}
            readOnly={!manage}
            value={note}
            placeholder="e.g. Gives 5% off above ৳20,000 · delivers on Thursday · ask for Rafiq"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="seg sv-seg">
          <button
            type="button"
            className={tab === 'prices' ? 'on' : ''}
            onClick={() => setTab('prices')}
          >
            <Icon name="tag" />
            Price book · {book.length}
          </button>
          <button
            type="button"
            className={tab === 'hist' ? 'on' : ''}
            onClick={() => setTab('hist')}
          >
            <Icon name="hist" />
            Purchases · {d.purchases.length}
          </button>
        </div>
        {tab === 'prices' ? (
          book.length ? (
            <>
              <div className="pb-wrap">
                <table className="pb-t">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="r">Last price</th>
                      <th>Last bought</th>
                      <th>Your note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {book.map((r) => {
                      const diff =
                        r.last.perPiece != null && r.before != null
                          ? r.last.perPiece - r.before
                          : 0;
                      return (
                        <tr key={r.key}>
                          <td>
                            <b>{r.name}</b>
                            <small>
                              Bought {r.times} {r.times === 1 ? 'time' : 'times'}
                            </small>
                          </td>
                          <td className="r num">
                            <b>
                              {r.last.perPiece != null ? (
                                <>
                                  {tk(r.last.perPiece)}
                                  <small>/piece</small>
                                </>
                              ) : (
                                <>
                                  {tk(r.last.total)}
                                  <small> total</small>
                                </>
                              )}
                            </b>
                            {diff ? (
                              <small className={diff > 0 ? 'up' : 'dn'}>
                                {diff > 0 ? '▲' : '▼'} {tk(Math.abs(diff))} vs before
                              </small>
                            ) : r.before != null ? (
                              <small>Same as before</small>
                            ) : null}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className="small">
                              {dd(r.last.date)} {r.last.date.slice(0, 4)}
                            </span>
                            <small>
                              {r.last.quantity ? `${r.last.quantity} pcs · ` : ''}
                              {tk(r.last.total)}
                            </small>
                          </td>
                          <td>
                            {manage ? (
                              <input
                                className="inp sm"
                                aria-label={`Note for ${r.name}`}
                                maxLength={PRICE_NOTE_MAX}
                                value={notes[r.key] ?? ''}
                                placeholder="e.g. Always ৳110, can get ৳105"
                                onChange={(e) =>
                                  setNotes((n) => ({ ...n, [r.key]: e.target.value }))
                                }
                              />
                            ) : (
                              <span className="small">{notes[r.key] ?? ''}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <small className="muted">
                Prices come from your purchases. Notes save when you press Save.
              </small>
            </>
          ) : (
            <div className="empty">No purchases from this supplier yet</div>
          )
        ) : d.purchases.length || d.payments.length ? (
          <div className="pay-list">
            {d.purchases.map((b) => (
              <div className="row" key={b.id}>
                <span className="small" style={{ width: 70 }}>
                  {dl(b.date)}
                </span>
                <span className="small ell" style={{ flex: 1 }}>
                  {b.items.map((i) => i.name + (i.quantity ? ` ×${i.quantity}` : '')).join(', ')}
                  {b.note ? (
                    <>
                      {' · '}
                      <span className="muted">{b.note}</span>
                    </>
                  ) : null}
                </span>
                <span className="small muted">{b.account ?? ''}</span>
                <b className="num small">{tk(b.total)}</b>
              </div>
            ))}
            {/* payments of dues left by older purchases */}
            {d.payments.map((p) => (
              <div className="row" key={p.id}>
                <span className="small" style={{ width: 70 }}>
                  {dl(p.date)}
                </span>
                <span className="small ell" style={{ flex: 1 }}>
                  Due paid{p.note ? ` · ${p.note}` : ''}
                </span>
                <span className="small muted">{p.account}</span>
                <b className="num small">{tk(p.amount)}</b>
                {manage ? (
                  <button
                    type="button"
                    className="ibtn sm red"
                    aria-label="Remove this payment"
                    disabled={pending}
                    onClick={() =>
                      lockGuard(p.date, () =>
                        start(async () => {
                          const r = await deleteSupplierPayment(p.id);
                          if (!r.ok) return toast(r.error);
                          onChanged('Payment removed');
                        }),
                      )
                    }
                  >
                    <Icon name="x" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">No purchases yet</div>
        )}
      </div>
    </Modal>
  );
}

/** "Last time: ৳110/piece × 50 on 2 Dec 2026 · note" under a purchase line (demo pbLastText). */
function lastPriceText(
  book: ReturnType<typeof supplierPriceBook>,
  notes: Record<string, string>,
  name: string,
) {
  const key = priceBookKey(name);
  const r = book.find((x) => x.key === key);
  if (!r) return null;
  return {
    price: r.last.perPiece,
    total: r.last.total,
    quantity: r.last.quantity,
    date: dl(r.last.date),
    note: notes[key] ?? null,
  };
}
