'use client';

import type { AccountStatement, MoneyAccount } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { recordEntry } from '@/app/admin/(panel)/accounts/actions';
import { Icon } from '../demo-icon';
import { tk, ToastProvider, useCopy, useToast } from '../panel/panel-ui';
import { dhakaDay } from './ledger';
import { accountColour } from './profit-cash-flow';

export function AccountsScreen(props: {
  accounts: MoneyAccount[];
  statement: AccountStatement | null;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

const shortDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Finance → Accounts (demo pageAccounts): balances, statement, move money between accounts. */
function Screen({
  accounts,
  statement,
  manage,
}: {
  accounts: MoneyAccount[];
  statement: AccountStatement | null;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const copy = useCopy();
  const [pending, start] = useTransition();
  const active = accounts.filter((a) => a.isActive);
  const selected = statement?.account;
  const bank = active.find((a) => a.kind === 'bank') ?? active[0];
  const cash = active.find((a) => a.kind === 'cash' && a.id !== bank?.id) ?? active[1];
  const [tr, setTr] = useState({
    from: bank?.id ?? '',
    to: cash?.id ?? '',
    amount: '',
    date: dhakaDay(),
    note: '',
  });
  const total = active.reduce((n, a) => n + a.balance, 0);

  const transfer = () => {
    const amount = Math.round(Number(tr.amount.replace(/[^\d.]/g, '')));
    if (tr.from === tr.to) return toast('Choose two different accounts');
    if (!amount) return toast('Enter an amount');
    start(async () => {
      const names = (id: string) => accounts.find((a) => a.id === id)?.name ?? '';
      const r = await recordEntry({
        type: 'transfer',
        date: tr.date,
        amount,
        accountId: tr.from,
        toAccountId: tr.to,
        category: null,
        note: tr.note.trim() || `${names(tr.from)} → ${names(tr.to)}`,
      });
      if (!r.ok) return toast(r.error);
      toast(`${tk(amount)} moved from ${names(tr.from)} to ${names(tr.to)}`);
      setTr({ ...tr, amount: '', note: '' });
      router.refresh();
    });
  };

  const csv = () =>
    [
      'Date,Category,Note,In,Out,Balance',
      ...(statement?.rows ?? []).map((r) =>
        [
          r.date,
          r.categoryLabel,
          `"${(r.note ?? '').replace(/"/g, "'")}"`,
          r.change > 0 ? r.change : '',
          r.change < 0 ? -r.change : '',
          r.balance,
        ].join(','),
      ),
    ].join('\n');

  return (
    <>
      <div
        className="kpis"
        style={{ gridTemplateColumns: `repeat(${Math.min(active.length + 1, 5)},minmax(0,1fr))` }}
      >
        {active.map((a) => (
          <Link
            key={a.id}
            href={`/admin/accounts/cash-book?account=${a.id}`}
            className={selected?.id === a.id ? 'card kpi acc-pick on' : 'card kpi acc-pick'}
            style={{
              ['--k' as string]: accountColour(a),
              color: 'inherit',
              textDecoration: 'none',
            }}
          >
            <div className="lbl">
              <Icon name={a.kind === 'mobile' ? 'phone' : 'cash'} />
              {a.name}
            </div>
            <div className="val num">{tk(a.balance)}</div>
            <div className="hint">{a.transactions} transactions</div>
          </Link>
        ))}
        <div className="card kpi" style={{ ['--k' as string]: 'var(--ink)' }}>
          <div className="lbl">
            <Icon name="grid" />
            Total balance
          </div>
          <div className="val num">{tk(total)}</div>
          <div className="hint">All accounts</div>
        </div>
      </div>
      <div className="pos" style={{ gridTemplateColumns: manage ? '1fr 340px' : '1fr' }}>
        <div className="card">
          <div className="m-head">
            <div className="grow">
              <h3 style={{ fontSize: 17 }}>
                {selected ? `${selected.name} statement` : 'Statement'}
              </h3>
              <div className="small muted">
                {selected
                  ? `Opening balance ${tk(selected.openingBalance)}${selected.note ? ` · ${selected.note}` : ''}`
                  : 'Add an account to start.'}
              </div>
            </div>
            {manage ? (
              <>
                {selected ? (
                  <Link className="btn sm" href={`/admin/accounts/money/${selected.id}/edit`}>
                    <Icon name="edit" />
                    Edit
                  </Link>
                ) : null}
                <Link className="btn sm" href="/admin/accounts/money/new">
                  <Icon name="plus" />
                  Add account
                </Link>
              </>
            ) : null}
            {statement ? (
              <button
                type="button"
                className="btn sm"
                onClick={() => copy(csv(), 'Statement copied as CSV')}
              >
                <Icon name="copy" />
                Copy CSV
              </button>
            ) : null}
          </div>
          <div className="tbl-wrap">
            <table className="simple" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Details</th>
                  <th style={{ textAlign: 'right' }}>In</th>
                  <th style={{ textAlign: 'right' }}>Out</th>
                  <th style={{ textAlign: 'right' }}>Balance</th>
                </tr>
              </thead>
              <tbody>
                {statement?.rows.length ? (
                  statement.rows.map((e) => (
                    <tr key={e.id}>
                      <td className="small muted" style={{ whiteSpace: 'nowrap' }}>
                        {shortDate(e.date)}
                      </td>
                      <td>
                        <b className="small">{e.categoryLabel}</b>
                        <div className="small muted">
                          {e.type === 'transfer'
                            ? `${e.account.name} → ${e.toAccount?.name ?? ''}${e.note ? ` · ${e.note}` : ''}`
                            : (e.note ?? '')}
                        </div>
                      </td>
                      <td
                        className="num"
                        style={{ textAlign: 'right', color: 'var(--ok)', fontWeight: 700 }}
                      >
                        {e.change > 0 ? tk(e.change) : ''}
                      </td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {e.change < 0 ? tk(-e.change) : ''}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        <b>{tk(e.balance)}</b>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>
                      <div className="empty">No transactions in this account.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        {manage ? (
          <div
            className="card"
            style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 className="section-title">Move money between accounts</h2>
            <div className="grid2">
              <label className="fl">
                From
                <select
                  className="inp"
                  value={tr.from}
                  onChange={(e) => setTr({ ...tr, from: e.target.value })}
                >
                  {active.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="fl">
                To
                <select
                  className="inp"
                  value={tr.to}
                  onChange={(e) => setTr({ ...tr, to: e.target.value })}
                >
                  {active.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid2">
              <label className="fl">
                Amount ৳
                <input
                  className="inp num"
                  inputMode="numeric"
                  value={tr.amount}
                  onChange={(e) => setTr({ ...tr, amount: e.target.value })}
                />
              </label>
              <label className="fl">
                Date
                <input
                  className="inp"
                  type="date"
                  max={dhakaDay()}
                  value={tr.date}
                  onChange={(e) => setTr({ ...tr, date: e.target.value })}
                />
              </label>
            </div>
            <label className="fl">
              Note
              <input
                className="inp"
                maxLength={300}
                placeholder="e.g. Cash withdrawal for salary"
                value={tr.note}
                onChange={(e) => setTr({ ...tr, note: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="btn primary"
              disabled={pending || active.length < 2}
              onClick={transfer}
            >
              <Icon name="refresh" />
              Transfer
            </button>
            <p className="small muted" style={{ margin: 0 }}>
              Transfers change balances only. They do not count as income or expense.
            </p>
          </div>
        ) : null}
      </div>
    </>
  );
}
