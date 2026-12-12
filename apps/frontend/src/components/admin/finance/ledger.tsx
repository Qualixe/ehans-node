'use client';

import {
  type AccountTransaction,
  type CategoryAmount,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type MoneyAccount,
  type TransactionsPage,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { recordEntry, removeEntry } from '@/app/admin/(panel)/accounts/actions';
import { Icon } from '../demo-icon';
import { ConfirmModal } from '../panel/order-modals';
import { tk, ToastProvider, useToast } from '../panel/panel-ui';
import { accountColour } from './profit-cash-flow';

export interface LedgerFilters {
  type?: 'income' | 'expense';
  category?: string;
  page: number;
}

/** Today in Dhaka, "2026-11-30". */
export const dhakaDay = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const shortDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Demo pill colour per entry. */
function pillOf(t: AccountTransaction): string {
  if (t.type === 'income') return 'pill t-confirmed';
  if (t.type === 'transfer') return 'pill t-new';
  if (t.category === 'ads') return 'pill t-hold';
  if (t.category === 'stock') return 'pill t-packed';
  return 'pill t-returned';
}

export function Ledger(props: {
  accounts: MoneyAccount[];
  list: TransactionsPage;
  spending: CategoryAmount[];
  filters: LedgerFilters;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Finance → Income & expenses (demo pageLedger). */
function Screen({
  accounts,
  list,
  spending,
  filters,
  manage,
}: {
  accounts: MoneyAccount[];
  list: TransactionsPage;
  spending: CategoryAmount[];
  filters: LedgerFilters;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [q, setQ] = useState('');
  const [newType, setNewType] = useState<'expense' | 'income'>(
    filters.type === 'income' ? 'income' : 'expense',
  );
  const active = accounts.filter((a) => a.isActive);
  const [entry, setEntry] = useState({
    amount: '',
    date: dhakaDay(),
    category: filters.type === 'income' ? 'cod_payout' : 'ads',
    accountId: active[0]?.id ?? '',
    note: '',
  });
  const [deleting, setDeleting] = useState<AccountTransaction | null>(null);

  const go = (change: Partial<LedgerFilters>) => {
    const next = { ...filters, page: 1, ...change };
    const p = new URLSearchParams();
    if (next.category) p.set('category', next.category);
    if (next.page > 1) p.set('page', String(next.page));
    const base =
      next.type === 'income'
        ? '/admin/accounts/income'
        : next.type === 'expense'
          ? '/admin/accounts/expenses'
          : '/admin/accounts/transactions';
    start(() => router.push(`${base}${p.size ? `?${p}` : ''}`));
  };
  const rows = list.items.filter(
    (t) =>
      !q.trim() ||
      `${t.note ?? ''} ${t.categoryLabel} ${t.account.name} ${t.toAccount?.name ?? ''}`
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const cats = newType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const maxSpend = spending[0]?.amount ?? 1;

  const save = () => {
    const amount = Math.round(Number(entry.amount.replace(/[^\d.]/g, '')));
    if (!amount) return toast('Enter an amount');
    start(async () => {
      const r = await recordEntry({
        type: newType,
        date: entry.date,
        amount,
        accountId: entry.accountId,
        toAccountId: null,
        category: entry.category,
        note: entry.note.trim() || null,
      });
      if (!r.ok) return toast(r.error);
      toast(`${newType === 'income' ? 'Income' : 'Expense'} ${tk(amount)} saved`);
      setEntry({ ...entry, amount: '', note: '' });
      router.refresh();
    });
  };

  return (
    <>
      <div
        className="kpis"
        style={{
          gridTemplateColumns: `repeat(${Math.min(Math.max(active.length, 1), 4)},minmax(0,1fr))`,
        }}
      >
        {active.map((a) => (
          <div key={a.id} className="card kpi" style={{ ['--k' as string]: accountColour(a) }}>
            <div className="lbl">
              <Icon name={a.kind === 'mobile' ? 'phone' : 'cash'} />
              {a.name}
            </div>
            <div className="val num">{tk(a.balance)}</div>
            <div className="hint">Opening {tk(a.openingBalance)}</div>
          </div>
        ))}
        {!active.length ? (
          <div className="card kpi" style={{ ['--k' as string]: 'var(--slate)' }}>
            <div className="lbl">
              <Icon name="bank" />
              No accounts yet
            </div>
            <div className="hint">Add Cash, bKash or Bank under Accounts.</div>
          </div>
        ) : null}
      </div>
      <div className="pos" style={{ gridTemplateColumns: manage ? '1fr 360px' : '1fr' }}>
        <div className="card">
          <div className="toolbar" style={{ padding: '12px 12px 0' }}>
            <div className="search has-x">
              <Icon name="search" />
              <input
                className="inp"
                placeholder="Search note, category or account"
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
            <select
              className="inp"
              aria-label="Type"
              value={filters.type ?? 'all'}
              onChange={(e) =>
                go({
                  type:
                    e.target.value === 'all'
                      ? undefined
                      : (e.target.value as LedgerFilters['type']),
                  category: undefined,
                })
              }
            >
              <option value="all">In and out</option>
              <option value="income">Money in</option>
              <option value="expense">Money out</option>
            </select>
            <select
              className="inp"
              aria-label="Category"
              value={
                filters.category && filters.type ? `${filters.type}:${filters.category}` : 'all'
              }
              onChange={(e) => {
                if (e.target.value === 'all') return go({ category: undefined });
                const [type, category] = e.target.value.split(':') as [
                  'income' | 'expense',
                  string,
                ];
                go({ type, category });
              }}
            >
              <option value="all">All categories</option>
              {Object.entries(INCOME_CATEGORIES).map(([k, c]) => (
                <option key={`i${k}`} value={`income:${k}`}>
                  {c.label}
                </option>
              ))}
              {Object.entries(EXPENSE_CATEGORIES).map(([k, c]) => (
                <option key={`e${k}`} value={`expense:${k}`}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="tbl-wrap">
            <table className="simple" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Note</th>
                  <th>Account</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.length ? (
                  rows.map((t) => (
                    <tr key={t.id}>
                      <td className="small muted" style={{ whiteSpace: 'nowrap' }}>
                        {shortDate(t.date)}
                      </td>
                      <td>
                        <span className={pillOf(t)}>{t.categoryLabel}</span>
                      </td>
                      <td className="small">
                        {t.note ?? ''}
                        {t.createdBy ? <span className="muted"> · {t.createdBy}</span> : null}
                      </td>
                      <td className="small">
                        {t.toAccount ? `${t.account.name} → ${t.toAccount.name}` : t.account.name}
                      </td>
                      <td
                        className="num"
                        style={{
                          textAlign: 'right',
                          fontWeight: 800,
                          color: t.type === 'income' ? 'var(--ok)' : 'var(--ink)',
                        }}
                      >
                        {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}
                        {tk(t.amount)}
                      </td>
                      <td>
                        {manage ? (
                          <button
                            type="button"
                            className="ibtn sm red"
                            aria-label="Delete entry"
                            onClick={() => setDeleting(t)}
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
                      <div className="empty">No entries.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="tbl-foot">
            <span>{list.total} entries</span>
            <span className="row">
              <span className="num">
                In {tk(list.totals.income)} · Out {tk(list.totals.expense)}
              </span>
              {list.totalPages > 1 ? (
                <>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={list.page <= 1 || pending}
                    onClick={() => go({ page: list.page - 1 })}
                  >
                    Prev
                  </button>
                  <span className="num">
                    {list.page} / {list.totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={list.page >= list.totalPages || pending}
                    onClick={() => go({ page: list.page + 1 })}
                  >
                    Next
                  </button>
                </>
              ) : null}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {manage ? (
            <div
              className="card"
              style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <h2 className="section-title">Add an entry</h2>
              <div className="seg">
                {(
                  [
                    ['expense', 'Money out'],
                    ['income', 'Money in'],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    className={newType === k ? 'on' : ''}
                    onClick={() => {
                      setNewType(k);
                      setEntry({ ...entry, category: k === 'income' ? 'other' : 'ads' });
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="grid2">
                <label className="fl">
                  Amount (৳)
                  <input
                    className="inp num"
                    inputMode="numeric"
                    placeholder="0"
                    value={entry.amount}
                    onChange={(e) => setEntry({ ...entry, amount: e.target.value })}
                  />
                </label>
                <label className="fl">
                  Date
                  <input
                    className="inp"
                    type="date"
                    max={dhakaDay()}
                    value={entry.date}
                    onChange={(e) => setEntry({ ...entry, date: e.target.value })}
                  />
                </label>
              </div>
              <div className="grid2">
                <label className="fl">
                  Category
                  <select
                    className="inp"
                    value={entry.category}
                    onChange={(e) => setEntry({ ...entry, category: e.target.value })}
                  >
                    {Object.entries(cats).map(([k, c]) => (
                      <option key={k} value={k}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fl">
                  Account
                  <select
                    className="inp"
                    value={entry.accountId}
                    onChange={(e) => setEntry({ ...entry, accountId: e.target.value })}
                  >
                    {active.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="fl">
                Note
                <input
                  className="inp"
                  maxLength={300}
                  placeholder="e.g. Boost for oil dispenser"
                  value={entry.note}
                  onChange={(e) => setEntry({ ...entry, note: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="btn primary"
                disabled={pending || !active.length}
                onClick={save}
              >
                <Icon name="plus" />
                Save entry
              </button>
            </div>
          ) : null}
          <div className="card" style={{ padding: 16 }}>
            <h2 className="section-title">Spending · last 30 days</h2>
            <div className="list" style={{ marginTop: 6 }}>
              {spending.length ? (
                spending.map((c) => (
                  <div
                    key={c.label}
                    className="li"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 5 }}
                  >
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <span className="small" style={{ fontWeight: 600 }}>
                        {c.label}
                      </span>
                      <b className="num small">{tk(c.amount)}</b>
                    </div>
                    <div className="bar">
                      <i
                        style={{
                          width: `${(c.amount / maxSpend) * 100}%`,
                          background: 'var(--brand)',
                        }}
                      ></i>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty" style={{ padding: 20 }}>
                  Nothing spent in the last 30 days.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {deleting ? (
        <ConfirmModal
          title="Delete this entry?"
          text={`${deleting.categoryLabel} · ${tk(deleting.amount)} on ${shortDate(deleting.date)}. Account balances change with it.`}
          confirm="Delete"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            const r = await removeEntry(deleting.id);
            toast(r.ok ? 'Entry deleted' : r.error);
            setDeleting(null);
            if (r.ok) router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
