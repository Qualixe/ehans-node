'use client';

import type { AccountTransaction, MoneyAccount } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { Fragment, useState, useTransition } from 'react';
import { recordEntry } from '@/app/admin/(panel)/accounts/actions';
import {
  addMoneyAccount,
  removeMoneyAccount,
  saveOpeningBalances,
} from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '../demo-icon';
import { tk } from '../panel/fmt';
import { Modal, ToastProvider, useToast } from '../panel/panel-ui';
import { AccIcon, ENTRY_TYPE, dayWeek, entryDesc, money } from './ac-bits';
import { downloadCsv, printArea } from './ac-print';
import { DeleteEntry } from './entries-table';

export interface BookEntry {
  t: AccountTransaction;
  /** money in for the account(s) shown */
  in: boolean;
  /** balance after this entry */
  balance: number;
}

export interface BookDay {
  date: string;
  open: number;
  in: number;
  out: number;
  close: number;
  entries: BookEntry[];
}

/**
 * Cash book month table (demo acBook): one row per day (newest first) with opening, money in,
 * money out and closing; click a day to see its entries with the running balance.
 */
export function CashBookTable(props: {
  days: BookDay[];
  monthLabel: string;
  scope: string;
  open: number;
  totalIn: number;
  totalOut: number;
  today: string;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <BookTable {...props} />
    </ToastProvider>
  );
}

function BookTable({
  days,
  monthLabel,
  scope,
  open,
  totalIn,
  totalOut,
  today,
  manage,
}: {
  days: BookDay[];
  monthLabel: string;
  scope: string;
  open: number;
  totalIn: number;
  totalOut: number;
  today: string;
  manage: boolean;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const [ask, setAsk] = useState<AccountTransaction | null>(null);
  const right = { textAlign: 'right' } as const;
  return (
    <div className="card bk" id="bkPrint">
      <div className="bk-ph">
        <b>Ehans Mart · Cash book</b>
        <span>
          {monthLabel} · {scope}
        </span>
      </div>
      <table className="simple st bk-t">
        <thead>
          <tr>
            <th>Day</th>
            <th style={right}>Opening</th>
            <th style={right}>Money in</th>
            <th style={right}>Money out</th>
            <th style={right}>Closing</th>
            <th style={right}>Entries</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <Fragment key={d.date}>
              <tr
                className={`bk-r ${shown === d.date ? 'on' : ''} ${d.entries.length ? '' : 'nil'}`}
                data-act={d.entries.length ? 'day' : undefined}
                onClick={
                  d.entries.length ? () => setShown(shown === d.date ? null : d.date) : undefined
                }
              >
                <td>
                  <b>{dayWeek(d.date)}</b>
                  {d.date === today ? (
                    <>
                      {' '}
                      <span className="tagx tm">Today</span>
                    </>
                  ) : null}
                </td>
                <td className="num" style={right}>
                  {money(d.open)}
                </td>
                <td className="num" style={{ ...right, color: 'var(--ok)' }}>
                  {d.in ? `+${tk(d.in)}` : <span className="muted">—</span>}
                </td>
                <td className="num" style={right}>
                  {d.out ? `−${tk(d.out)}` : <span className="muted">—</span>}
                </td>
                <td className="num" style={right}>
                  <b>{money(d.close)}</b>
                </td>
                <td className="small muted" style={right}>
                  {d.entries.length || ''}
                </td>
                <td className="bk-ch">
                  {d.entries.length ? <span className="chev">›</span> : null}
                </td>
              </tr>
              {shown === d.date ? (
                <tr className="bk-x">
                  <td colSpan={7}>
                    {d.entries.map((e) => (
                      <div className="bk-e" key={e.t.id}>
                        <span className={`bk-ty ${e.in ? 'in' : ''}`}>{e.in ? 'In' : 'Out'}</span>
                        <b>{entryDesc(e.t)}</b>
                        <small>
                          {e.t.type === 'transfer'
                            ? `${e.t.account.name} → ${e.t.toAccount?.name ?? ''}`
                            : e.t.account.name}
                          {e.t.note ? ` · ${e.t.note}` : ''}
                        </small>
                        <b className="num" style={{ color: e.in ? 'var(--ok)' : 'var(--ink)' }}>
                          {e.in ? '+' : '−'}
                          {tk(e.t.amount)}
                        </b>
                        <span className="num bk-rb">{money(e.balance)}</span>
                        {manage ? (
                          <button
                            type="button"
                            className="ibtn sm"
                            aria-label="Delete entry"
                            title={`Delete this ${ENTRY_TYPE[e.t.type].toLowerCase()}`}
                            onClick={() => setAsk(e.t)}
                          >
                            <Icon name="trash" />
                          </button>
                        ) : (
                          <span style={{ width: 28 }}></span>
                        )}
                      </div>
                    ))}
                  </td>
                </tr>
              ) : null}
            </Fragment>
          ))}
          {!days.length ? (
            <tr>
              <td colSpan={7}>
                <div className="empty">Nothing in this month</div>
              </td>
            </tr>
          ) : null}
          <tr className="tot">
            <td>{monthLabel}</td>
            <td className="num" style={right}>
              {money(open)}
            </td>
            <td className="num" style={right}>
              +{tk(totalIn)}
            </td>
            <td className="num" style={right}>
              −{tk(totalOut)}
            </td>
            <td className="num" style={right}>
              {money(open + totalIn - totalOut)}
            </td>
            <td colSpan={2}></td>
          </tr>
        </tbody>
      </table>
      <div className="bk-sig">
        <span>Checked by</span>
        <span>Approved by</span>
      </div>
      {ask ? <DeleteEntry t={ask} onClose={() => setAsk(null)} /> : null}
    </div>
  );
}

/** "Print month": the cash book table in its own window. */
export function PrintBookButton() {
  return (
    <button
      type="button"
      className="btn"
      onClick={() => {
        const el = document.getElementById('bkPrint');
        if (!el) return;
        const copy = el.cloneNode(true) as HTMLElement;
        copy.classList.remove('card');
        const box = document.createElement('div');
        box.className = 'rk-paper';
        box.appendChild(copy);
        printArea(box);
      }}
    >
      <Icon name="print" />
      Print month
    </button>
  );
}

/** "Download for Excel": the month's entries with the running balance. */
export function CsvButton({ filename, days }: { filename: string; days: BookDay[] }) {
  return (
    <button
      type="button"
      className="btn"
      onClick={() => {
        const rows: (string | number)[][] = [
          ['Date', 'Type', 'Details', 'Account', 'Note', 'In', 'Out', 'Balance'],
        ];
        for (const d of [...days].reverse())
          for (const e of d.entries)
            rows.push([
              e.t.date,
              ENTRY_TYPE[e.t.type],
              entryDesc(e.t),
              e.t.type === 'transfer'
                ? `${e.t.account.name} > ${e.t.toAccount?.name ?? ''}`
                : e.t.account.name,
              e.t.note ?? '',
              e.in ? e.t.amount : '',
              e.in ? '' : e.t.amount,
              e.balance,
            ]);
        downloadCsv(filename, rows);
      }}
    >
      <Icon name="copy" />
      Download for Excel
    </button>
  );
}

/** "Manage accounts" (demo openAcOpenBal): rename, add or delete accounts, set what each began with. */
export function OpeningButton({ accounts }: { accounts: MoneyAccount[] }) {
  const [open, setOpen] = useState(false);
  return (
    <ToastProvider>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}>
        <Icon name="edit" />
        Manage accounts
      </button>
      {open ? <OpeningModal accounts={accounts} onClose={() => setOpen(false)} /> : null}
    </ToastProvider>
  );
}

function OpeningModal({ accounts, onClose }: { accounts: MoneyAccount[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [rows, setRows] = useState(
    accounts.map((a) => ({ a, name: a.name, open: String(a.openingBalance) })),
  );
  const set = (i: number, patch: Partial<{ name: string; open: string }>) =>
    setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const [adding, setAdding] = useState<{
    name: string;
    kind: MoneyAccount['kind'];
    open: string;
  } | null>(null);
  const add = () =>
    adding &&
    start(async () => {
      if (!adding.name.trim()) return setError('Type the account name.');
      const r = await addMoneyAccount({
        name: adding.name.trim(),
        kind: adding.kind,
        note: null,
        openingBalance: Number(adding.open.replace(/[^\d-]/g, '')) || 0,
        isActive: true,
      });
      if (!r.ok) return setError(r.error);
      setError('');
      toast(`${adding.name.trim()} added`);
      setAdding(null);
      router.refresh();
      onClose();
    });
  const remove = (a: MoneyAccount) =>
    start(async () => {
      const r = await removeMoneyAccount(a.id);
      if (!r.ok) return setError(r.error);
      setError('');
      setRows((list) => list.filter((x) => x.a.id !== a.id));
      toast(`${a.name} deleted`);
      router.refresh();
    });
  const save = () =>
    start(async () => {
      const list = rows
        .filter((x) => x.name.trim() !== x.a.name || String(x.a.openingBalance) !== x.open.trim())
        .map((x) => ({
          id: x.a.id,
          input: {
            name: x.name.trim() || x.a.name,
            kind: x.a.kind,
            note: x.a.note,
            openingBalance: Number(x.open.replace(/[^\d-]/g, '')) || 0,
            isActive: x.a.isActive,
          },
        }));
      const r = await saveOpeningBalances(list);
      if (!r.ok) return setError(r.error);
      toast('Accounts saved');
      onClose();
      router.refresh();
    });
  return (
    <Modal
      title="Manage accounts"
      subtitle="Rename, add or delete an account and set the money you started with"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            Save
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="ob-r ob-h">
          <span></span>
          <small>Account name</small>
          <small>Opening balance ৳</small>
          <span></span>
        </div>
        {rows.map((x, i) => (
          <div className="ob-r" key={x.a.id}>
            <AccIcon a={x.a} />
            <input
              className="inp"
              value={x.name}
              aria-label="Account name"
              onChange={(e) => set(i, { name: e.target.value })}
            />
            <input
              className="inp num"
              inputMode="numeric"
              value={x.open}
              aria-label="Opening balance"
              onChange={(e) => set(i, { open: e.target.value })}
            />
            {x.a.transactions ? (
              <span className="small muted" title="Has entries, so it can't be deleted">
                {x.a.isActive ? '' : 'Off'}
              </span>
            ) : (
              <button
                type="button"
                className="ibtn sm red"
                aria-label="Delete account"
                title="Delete account"
                disabled={pending}
                onClick={() => remove(x.a)}
              >
                <Icon name="trash" />
              </button>
            )}
          </div>
        ))}
        {adding ? (
          <div
            className="card"
            style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div className="grid2">
              <label className="fl">
                Name *
                <input
                  className="inp"
                  autoFocus
                  value={adding.name}
                  placeholder="e.g. City Bank"
                  onChange={(e) => setAdding({ ...adding, name: e.target.value })}
                />
              </label>
              <label className="fl">
                Type
                <select
                  className="inp"
                  value={adding.kind}
                  onChange={(e) =>
                    setAdding({ ...adding, kind: e.target.value as MoneyAccount['kind'] })
                  }
                >
                  <option value="bank">Bank</option>
                  <option value="mobile">bKash / Nagad / Rocket</option>
                  <option value="cash">Cash</option>
                </select>
              </label>
            </div>
            <label className="fl">
              Opening balance ৳
              <input
                className="inp num"
                inputMode="numeric"
                value={adding.open}
                placeholder="e.g. 0"
                onChange={(e) => setAdding({ ...adding, open: e.target.value })}
              />
            </label>
            <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn sm" onClick={() => setAdding(null)}>
                Cancel
              </button>
              <button type="button" className="btn sm primary" disabled={pending} onClick={add}>
                <Icon name="check" />
                Add
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              className="btn sm"
              onClick={() => setAdding({ name: '', kind: 'bank', open: '' })}
            >
              <Icon name="plus" />
              Add account
            </button>
          </div>
        )}
        <small className="muted">
          Changing these updates every balance and statement. An account that already has entries
          can&apos;t be deleted.
        </small>
        {error ? (
          <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
            <Icon name="alert" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

/** "Count cash" (demo openAcCount): count the notes; a difference is recorded to fix the book. */
export function CountCashButton({ account, today }: { account: MoneyAccount; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <ToastProvider>
      <button type="button" className="btn sm dark-b" onClick={() => setOpen(true)}>
        <Icon name="cash" />
        Count cash
      </button>
      {open ? <CountModal account={account} today={today} onClose={() => setOpen(false)} /> : null}
    </ToastProvider>
  );
}

function CountModal({
  account,
  today,
  onClose,
}: {
  account: MoneyAccount;
  today: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [count, setCount] = useState<Record<number, string>>({});
  const book = account.balance;
  const total = NOTES.reduce((n, v) => n + v * (Number(count[v]?.replace(/\D/g, '')) || 0), 0);
  const diff = total - book;
  const save = () => {
    if (!total) return setError('Type how many notes you counted.');
    if (!diff) {
      toast('Cash matched the book ✓');
      return onClose();
    }
    start(async () => {
      const r = await recordEntry({
        type: diff > 0 ? 'income' : 'expense',
        date: today,
        amount: Math.abs(diff),
        accountId: account.id,
        toAccountId: null,
        category: diff > 0 ? 'adjustment' : 'other',
        note: `Cash count ${tk(total)} (book said ${tk(book)})`,
      });
      if (!r.ok) return setError(r.error);
      toast(`Book fixed by ${tk(Math.abs(diff))}`);
      onClose();
      router.refresh();
    });
  };
  return (
    <Modal
      title={`Count ${account.name}`}
      subtitle="Count the notes in the box. We'll match it with the book."
      size="mid"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            Save count
          </button>
        </>
      }
    >
      <div className="cc-grid">
        {NOTES.map((n) => {
          const q = Number(count[n]?.replace(/\D/g, '')) || 0;
          return (
            <label className="cc-n" key={n}>
              <span className="cc-note">৳{n}</span>
              <em>×</em>
              <input
                className="inp"
                inputMode="numeric"
                placeholder="e.g. 4"
                value={count[n] ?? ''}
                onChange={(e) => setCount((c) => ({ ...c, [n]: e.target.value }))}
              />
              <b className="num">{q ? tk(n * q) : '—'}</b>
            </label>
          );
        })}
      </div>
      <div className="cc-res">
        <div>
          <small>Book says</small>
          <b className="num">{money(book)}</b>
        </div>
        <div>
          <small>You counted</small>
          <b className="num">{tk(total)}</b>
        </div>
        <div className={!total ? '' : diff === 0 ? 'ok' : 'bad'}>
          <small>Difference</small>
          <b className="num">
            {!total
              ? '—'
              : diff === 0
                ? 'Matched ✓'
                : `${diff > 0 ? '+' : '−'}${tk(Math.abs(diff))}`}
          </b>
        </div>
      </div>
      <p className="small muted" style={{ margin: '10px 0 0' }}>
        If it doesn&apos;t match, saving adds an &quot;Other income&quot; or &quot;Other
        expense&quot; entry for the difference so the book equals the box.
      </p>
      {error ? (
        <div
          className="cust-hint"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)', marginTop: 10 }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
    </Modal>
  );
}
