'use client';

import type {
  MoneyAccount,
  StockChoice,
  SupplierDetail,
  SupplierInput,
  SupplierRow,
  SuppliersPage,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  deletePurchase,
  deleteSupplier,
  deleteSupplierPayment,
  paySupplier,
  savePurchase,
  saveSupplier,
  supplierDetail,
} from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '../demo-icon';
import { fmtPhone, Modal, tk, ToastProvider, useToast } from '../panel/panel-ui';

const dd = (day: string | null) =>
  day
    ? new Date(`${day}T12:00:00+06:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Dhaka',
      })
    : '—';
const num = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

function ErrorBox({ error }: { error: string | null }) {
  return error ? (
    <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
      <Icon name="alert" />
      <span>{error}</span>
    </div>
  ) : null;
}

export function SuppliersScreen(props: {
  page: SuppliersPage;
  choices: StockChoice[];
  accounts: MoneyAccount[];
  today: string;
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
  | null;

/** Accounts → Suppliers (client's Accounts demo acSuppliers). */
function Screen({
  page,
  choices,
  accounts,
  today,
  manage,
  openBuy,
}: {
  page: SuppliersPage;
  choices: StockChoice[];
  accounts: MoneyAccount[];
  today: string;
  manage: boolean;
  openBuy: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(
    openBuy && manage && page.suppliers.length ? { kind: 'buy', supplierId: null } : null,
  );
  const [sure, setSure] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const S = page.suppliers;
  const due = S.reduce((n, s) => n + s.due, 0);
  const owed = S.filter((s) => s.due > 0).length;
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

  const words = q.trim().toLowerCase();
  const rows = S.filter(
    (s) => !words || `${s.name} ${s.phone ?? ''} ${s.address ?? ''}`.toLowerCase().includes(words),
  );
  const right = { textAlign: 'right' } as const;
  const ini = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('');

  return (
    <div className="ac-page">
      <div className="ac-top">
        <div>
          <h2 className="dash-h">Suppliers</h2>
          <div className="small muted">
            {S.length} {S.length === 1 ? 'supplier' : 'suppliers'} · bought {tk(page.month.bought)}{' '}
            this month ({page.month.purchases}{' '}
            {page.month.purchases === 1 ? 'purchase' : 'purchases'}) · paid {tk(page.month.paid)}
            {due
              ? ` · you owe ${tk(due)} to ${owed === 1 ? '1 supplier' : `${owed} suppliers`}`
              : ''}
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
              <button
                type="button"
                className="btn primary"
                onClick={() =>
                  S.length
                    ? setDialog({ kind: 'buy', supplierId: null })
                    : (toast('Add a supplier first'), setDialog({ kind: 'supplier', row: null }))
                }
              >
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
                        <span
                          className="ac-ph ini"
                          style={{ width: 34, height: 34, fontSize: 13 }}
                          aria-hidden="true"
                        >
                          {ini(s.name)}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <button type="button" className="linkname" onClick={() => open(s.id)}>
                            {s.name}
                          </button>
                          <div className="small muted ell" style={{ maxWidth: 220 }}>
                            {s.address ?? s.note ?? ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="sp-ct">
                        {s.phone ? (
                          <>
                            <a href={`tel:${s.phone}`} title="Call">
                              <Icon name="phone" />
                              {fmtPhone(s.phone)}
                            </a>
                            <a
                              href={`https://wa.me/88${s.phone}`}
                              target="_blank"
                              rel="noopener"
                              title="WhatsApp"
                            >
                              <Icon name="wa" />
                            </a>
                          </>
                        ) : (
                          <span className="small muted">—</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="sup-pr" style={{ minHeight: 0 }}>
                        {s.products.length ? (
                          s.products.slice(0, 5).map((p) => (
                            <span
                              key={p.id}
                              className="thumb"
                              style={{ width: 26, height: 26, overflow: 'hidden' }}
                              title={p.name}
                            >
                              {p.image ? <img className="pi-photo" src={p.image} alt="" /> : null}
                            </span>
                          ))
                        ) : (
                          <span className="small muted">—</span>
                        )}
                        {s.products.length > 5 ? (
                          <span className="small muted">+{s.products.length - 5}</span>
                        ) : null}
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
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => setDialog({ kind: 'buy', supplierId: s.id })}
                          >
                            <Icon name="box" />
                            Purchase
                          </button>
                          {s.due ? (
                            <button
                              type="button"
                              className="btn sm dark-b"
                              onClick={() => setDialog({ kind: 'pay', row: s })}
                            >
                              Pay {tk(s.due)}
                            </button>
                          ) : null}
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
          <span className="small muted">Stock and buying cost are updated when you choose to</span>
        </div>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Date</th>
                <th>Supplier</th>
                <th>Products</th>
                <th>Paid</th>
                <th style={right}>Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {page.purchases.length ? (
                page.purchases.map((b) => (
                  <tr key={b.id}>
                    <td className="small" style={{ whiteSpace: 'nowrap' }}>
                      {dd(b.date)}
                    </td>
                    <td className="small">
                      <b>{b.supplier.name}</b>
                    </td>
                    <td className="small">
                      {b.items.map((i, k) => (
                        <div key={k}>
                          {i.name}{' '}
                          <span className="muted">
                            × {i.quantity} · {tk(i.quantity * i.unitCost)}
                          </span>
                        </div>
                      ))}
                      {b.note ? <div className="muted">{b.note}</div> : null}
                      {b.stockAdded ? null : <div className="muted">Stock not added</div>}
                    </td>
                    <td className="small">
                      {tk(b.paid)}
                      {b.total - b.paid ? (
                        <div style={{ color: 'var(--bad)' }}>{tk(b.total - b.paid)} due</div>
                      ) : null}
                    </td>
                    <td className="num" style={right}>
                      <b>{tk(b.total)}</b>
                    </td>
                    <td>
                      {manage ? (
                        <button
                          type="button"
                          className={`ibtn sm red ${sure === b.id ? 'sure' : ''}`}
                          title={sure === b.id ? 'Click again to delete' : 'Delete purchase'}
                          aria-label="Delete purchase"
                          disabled={pending}
                          onClick={() => {
                            if (sure !== b.id) {
                              setSure(b.id);
                              toast('Click the bin again to delete this purchase');
                              return;
                            }
                            start(async () => {
                              const r = await deletePurchase(b.id);
                              if (!r.ok) return toast(r.error);
                              toast('Purchase deleted · stock was not changed');
                              router.refresh();
                            });
                          }}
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
          onClose={() => setDialog(null)}
          onDone={() => done(dialog.row ? 'Supplier updated' : 'Supplier added')}
        />
      ) : null}
      {dialog?.kind === 'buy' ? (
        <PurchaseModal
          suppliers={S}
          supplierId={dialog.supplierId ?? S[0]?.id ?? ''}
          choices={choices}
          accounts={active}
          today={today}
          onClose={() => setDialog(null)}
          onDone={(total, dueLeft) =>
            done(`Purchase saved · ${tk(total)}${dueLeft ? ` · ${tk(dueLeft)} due` : ''}`)
          }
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
          onClose={() => setDialog(null)}
          onEdit={() => setDialog({ kind: 'supplier', row: dialog.detail })}
          onChanged={(msg) => done(msg)}
        />
      ) : null}
    </div>
  );
}

function SupplierModal({
  row,
  onClose,
  onDone,
}: {
  row: SupplierRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [f, setF] = useState<SupplierInput>({
    name: row?.name ?? '',
    phone: row?.phone ?? '',
    address: row?.address ?? '',
    note: row?.note ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal
      title={row ? `Edit ${row.name}` : 'Add supplier'}
      subtitle="Someone you buy products from"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending}
            onClick={() => {
              if (!f.name.trim()) return setError('Type the supplier name.');
              start(async () => {
                const r = await saveSupplier(row?.id ?? null, f);
                if (!r.ok) return setError(r.error);
                onDone();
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
        <div className="grid2">
          <label className="fl">
            Name *
            <input
              className="inp"
              maxLength={100}
              value={f.name}
              placeholder="Shop or person name"
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </label>
          <label className="fl">
            Phone
            <input
              className="inp"
              inputMode="numeric"
              maxLength={20}
              value={f.phone ?? ''}
              placeholder="01XXXXXXXXX"
              onChange={(e) => setF({ ...f, phone: e.target.value })}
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
            onChange={(e) => setF({ ...f, address: e.target.value })}
          />
        </label>
        <label className="fl">
          What they supply
          <input
            className="inp"
            maxLength={200}
            value={f.note ?? ''}
            placeholder="e.g. Kitchen items, 3 days delivery"
            onChange={(e) => setF({ ...f, note: e.target.value })}
          />
        </label>
      </div>
    </Modal>
  );
}

interface Line {
  key: string;
  quantity: string;
  unitCost: string;
}

function PurchaseModal({
  suppliers,
  supplierId,
  choices,
  accounts,
  today,
  onClose,
  onDone,
}: {
  suppliers: SupplierRow[];
  supplierId: string;
  choices: StockChoice[];
  accounts: MoneyAccount[];
  today: string;
  onClose: () => void;
  onDone: (total: number, due: number) => void;
}) {
  const keyOf = (c: StockChoice) => `${c.productId}:${c.variantId ?? ''}`;
  const [sid, setSid] = useState(supplierId);
  const [date, setDate] = useState(today);
  const [lines, setLines] = useState<Line[]>([{ key: '', quantity: '1', unitCost: '' }]);
  const [paid, setPaid] = useState<string | null>(null);
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.kind === 'bank')?.id ?? accounts[0]?.id ?? '',
  );
  const [note, setNote] = useState('');
  const [addStock, setAddStock] = useState(true);
  const [updateCost, setUpdateCost] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = lines.reduce((n, l) => n + num(l.quantity) * num(l.unitCost), 0);
  const paidNow = paid === null ? total : Math.min(total, num(paid));
  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  const save = () => {
    setError(null);
    const items = lines
      .filter((l) => l.key)
      .map((l) => {
        const c = choices.find((x) => keyOf(x) === l.key)!;
        return {
          productId: c.productId,
          variantId: c.variantId,
          quantity: num(l.quantity),
          unitCost: num(l.unitCost),
        };
      });
    if (!items.length || items.some((i) => !i.quantity || !i.unitCost))
      return setError('Pick a product and type pieces and cost for every line.');
    if (paidNow > 0 && !accountId) return setError('Choose the account it was paid from.');
    start(async () => {
      const r = await savePurchase({
        supplierId: sid,
        date,
        items,
        paid: paidNow,
        accountId: paidNow > 0 ? accountId : null,
        note: note.trim() || null,
        addStock,
        updateCost,
      });
      if (!r.ok) return setError(r.error);
      onDone(total, total - paidNow);
    });
  };

  return (
    <Modal
      title="Product purchase"
      subtitle="Buying stock from a supplier"
      size="mid"
      onClose={onClose}
      footer={
        <>
          <div className="grow small" style={{ marginRight: 'auto' }}>
            Total{' '}
            <b className="num" style={{ fontSize: 16, color: 'var(--ink)' }}>
              {tk(total)}
            </b>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            Save purchase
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
              max={today}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        <div className="panel" style={{ gap: 8 }}>
          <h4>
            <Icon name="box" />
            Products
          </h4>
          {lines.map((l, i) => (
            <div className="by-row" key={i}>
              <select
                className="inp"
                aria-label="Product"
                value={l.key}
                onChange={(e) => {
                  const c = choices.find((x) => keyOf(x) === e.target.value);
                  setLine(i, {
                    key: e.target.value,
                    unitCost: l.unitCost || (c?.costPerItem ? String(c.costPerItem) : ''),
                  });
                }}
              >
                <option value="">Pick product…</option>
                {choices.map((c) => (
                  <option key={keyOf(c)} value={keyOf(c)}>
                    {c.name} ({c.stock} in stock)
                  </option>
                ))}
              </select>
              <input
                className="inp num"
                inputMode="numeric"
                placeholder="Pieces"
                aria-label="Pieces"
                value={l.quantity}
                onChange={(e) => setLine(i, { quantity: e.target.value })}
              />
              <input
                className="inp num"
                inputMode="numeric"
                placeholder="Cost / piece"
                aria-label="Cost per piece"
                value={l.unitCost}
                onChange={(e) => setLine(i, { unitCost: e.target.value })}
              />
              <b className="num small" style={{ textAlign: 'right' }}>
                {tk(num(l.quantity) * num(l.unitCost))}
              </b>
              {lines.length > 1 ? (
                <button
                  type="button"
                  className="ibtn sm red"
                  aria-label="Remove"
                  onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}
                >
                  <Icon name="x" />
                </button>
              ) : (
                <span></span>
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => setLines((ls) => [...ls, { key: '', quantity: '1', unitCost: '' }])}
          >
            <Icon name="plus" />
            Add another product
          </button>
        </div>
        <div className="grid3">
          <label className="fl">
            Paid now ৳
            <input
              className="inp num"
              inputMode="numeric"
              value={paid ?? String(total || '')}
              onChange={(e) => setPaid(e.target.value)}
            />
            <span className="hint-t">
              {total - paidNow > 0 ? `${tk(total - paidNow)} will be due` : ''}
            </span>
          </label>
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
              placeholder="Memo no, cargo…"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>
        <label className="tg">
          <input
            type="checkbox"
            checked={addStock}
            onChange={(e) => setAddStock(e.target.checked)}
          />
          <span></span>Add these pieces to stock
        </label>
        <label className="tg">
          <input
            type="checkbox"
            checked={updateCost}
            onChange={(e) => setUpdateCost(e.target.checked)}
          />
          <span></span>Update each product&apos;s buying cost to this price
        </label>
      </div>
    </Modal>
  );
}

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
            className="btn primary"
            disabled={pending}
            onClick={() => {
              const a = num(amount);
              if (!a) return setError('Type the amount.');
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
            <Icon name="check" />
            Pay supplier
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
      </div>
    </Modal>
  );
}

function DetailModal({
  d,
  manage,
  onClose,
  onEdit,
  onChanged,
}: {
  d: SupplierDetail;
  manage: boolean;
  onClose: () => void;
  onEdit: () => void;
  onChanged: (msg: string) => void;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const history = [
    ...d.purchases.map((p) => ({
      id: p.id,
      date: p.date,
      pay: false,
      text: p.items.map((i) => `${i.name} ×${i.quantity}`).join(', '),
      value: p.total,
      extra: p.total - p.paid ? `due ${tk(p.total - p.paid)}` : '',
    })),
    ...d.payments.map((p) => ({
      id: p.id,
      date: p.date,
      pay: true,
      text: `${p.account}${p.note ? ` · ${p.note}` : ''}`,
      value: p.amount,
      extra: '',
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <Modal
      title={d.name}
      subtitle={`Bought ${tk(d.bought)} · paid ${tk(d.paid)} · due ${tk(d.due)}`}
      size="mid"
      onClose={onClose}
      footer={
        manage ? (
          <>
            <button
              type="button"
              className="btn red-t"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteSupplier(d.id);
                  if (!r.ok) return toast(r.error);
                  onChanged('Supplier deleted');
                })
              }
            >
              <Icon name="trash" />
              Delete
            </button>
            <span style={{ flex: 1 }}></span>
            <button type="button" className="btn" onClick={onEdit}>
              <Icon name="edit" />
              Edit
            </button>
          </>
        ) : null
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="small muted">
          {[d.phone ? fmtPhone(d.phone) : null, d.address, d.note].filter(Boolean).join(' · ') ||
            'No details'}
        </div>
        {history.length ? (
          <div className="pay-list">
            {history.map((h) => (
              <div className="row" key={h.id}>
                <span
                  className={`pill ${h.pay ? 't-confirmed' : 't-packed'}`}
                  style={{ fontSize: 11 }}
                >
                  {h.pay ? 'Payment' : 'Purchase'}
                </span>
                <span className="small">
                  {dd(h.date)} · {h.text}
                  {h.extra ? <span style={{ color: 'var(--bad)' }}> · {h.extra}</span> : null}
                </span>
                <b className="num" style={{ marginLeft: 'auto' }}>
                  {tk(h.value)}
                </b>
                {manage && h.pay ? (
                  <button
                    type="button"
                    className="ibtn sm red"
                    aria-label="Remove this payment"
                    title="Remove this payment"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await deleteSupplierPayment(h.id);
                        if (!r.ok) return toast(r.error);
                        onChanged('Payment removed');
                      })
                    }
                  >
                    <Icon name="x" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">No purchases or payments yet</div>
        )}
      </div>
    </Modal>
  );
}
