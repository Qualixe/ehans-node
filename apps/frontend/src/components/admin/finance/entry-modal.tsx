'use client';

import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  INCOME_CATEGORIES,
  type IncomeCategory,
  type MoneyAccount,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import { recordEntry } from '@/app/admin/(panel)/accounts/actions';
import { Icon, type DemoIconName } from '../demo-icon';
import { tk } from '../panel/fmt';
import { Modal, ToastProvider, useToast } from '../panel/panel-ui';
import { AccLogo } from './ac-bits';
import { EXPENSE_META } from './expense-meta';

export type EntryKind = 'income' | 'expense' | 'transfer';

const INCOME_META: Record<IncomeCategory, [DemoIconName, string]> = {
  cod_payout: ['truck', 'Courier sent your COD money'],
  investment: ['wallet', 'Your own money put in'],
  other: ['plus', 'Anything else'],
};
const digits = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
const pickAccount = (accounts: MoneyAccount[], kind: MoneyAccount['kind']) =>
  accounts.find((a) => a.kind === kind)?.id ?? accounts[0]?.id ?? '';

/**
 * The Accounts demo's money pop-ups: "Add money" (account tiles + source tiles), "Add expense"
 * (account tiles + category tiles) and "Transfer". Saves through the transactions API.
 */
export function EntryButton({
  kind,
  accounts,
  today,
  account,
  category,
  amount,
  note,
  title,
  className,
  children,
}: {
  kind: EntryKind;
  accounts: MoneyAccount[];
  today: string;
  /** preselected account (id) */
  account?: string;
  category?: string;
  amount?: number;
  note?: string;
  title?: string;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <ToastProvider>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open ? (
        <EntryModal
          kind={kind}
          accounts={accounts.filter((a) => a.isActive)}
          today={today}
          account={account}
          category={category}
          amount={amount}
          note={note}
          title={title}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </ToastProvider>
  );
}

export function EntryModal({
  kind,
  accounts,
  today,
  account,
  category,
  amount,
  note,
  title,
  onClose,
}: {
  kind: EntryKind;
  accounts: MoneyAccount[];
  today: string;
  account?: string;
  category?: string;
  amount?: number;
  note?: string;
  title?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [acc, setAcc] = useState(
    account ?? pickAccount(accounts, kind === 'income' ? 'bank' : 'cash'),
  );
  const [to, setTo] = useState(
    accounts.find((a) => a.id !== (account ?? pickAccount(accounts, 'bank')))?.id ?? '',
  );
  const [cat, setCat] = useState(category ?? '');
  const [amt, setAmt] = useState(amount ? String(amount) : '');
  const [date, setDate] = useState(today);
  const [text, setText] = useState(note ?? '');

  const save = () => {
    const value = digits(amt);
    if (!value) return setError('Type the amount.');
    if (kind !== 'transfer' && !cat)
      return setError(kind === 'income' ? 'Pick where the money came from.' : 'Pick a category.');
    if (kind === 'transfer' && acc === to) return setError('Pick two different accounts.');
    setError('');
    start(async () => {
      const r = await recordEntry({
        type: kind,
        date,
        amount: value,
        accountId: acc,
        toAccountId: kind === 'transfer' ? to : null,
        category: kind === 'transfer' ? null : cat,
        note: text.trim() || null,
      });
      if (!r.ok) return setError(r.error);
      const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? '';
      toast(
        kind === 'income'
          ? `${tk(value)} added to ${name(acc)}`
          : kind === 'expense'
            ? `Expense ${tk(value)} added`
            : `${tk(value)} moved from ${name(acc)} to ${name(to)}`,
      );
      onClose();
      router.refresh();
    });
  };

  const tiles = (
    <div className={`am-acc ${kind === 'expense' ? 'ex-acc' : ''}`}>
      {accounts.map((a) => (
        <button
          type="button"
          key={a.id}
          className={`am-a ${a.id === acc ? 'on' : ''}`}
          onClick={() => setAcc(a.id)}
        >
          <AccLogo a={a} />
          <span>
            <b>{a.name}</b>
            <small className="num">{tk(a.balance)}</small>
          </span>
          {a.id === acc && kind === 'income' ? (
            <i className="am-ck">
              <Icon name="check" />
            </i>
          ) : null}
        </button>
      ))}
    </div>
  );

  const heading =
    title ??
    (kind === 'income' ? 'Add money' : kind === 'expense' ? 'Add expense' : 'Transfer money');
  const sub =
    kind === 'income'
      ? 'Money that came into one of your accounts'
      : kind === 'expense'
        ? 'Money that went out of one of your accounts'
        : 'Move money between your accounts · not counted as income or expense';

  return (
    <Modal
      title={heading}
      subtitle={sub}
      size={kind === 'transfer' ? 'md' : 'mid'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name={kind === 'income' ? 'plus' : 'check'} />
            {kind === 'income' ? 'Add money' : kind === 'expense' ? 'Add expense' : 'Transfer'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {kind === 'transfer' ? (
          <div className="grid2">
            <label className="fl">
              From
              <select className="inp" value={acc} onChange={(e) => setAcc(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="fl">
              To
              <select className="inp" value={to} onChange={(e) => setTo(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="fl">
            {kind === 'income' ? 'Account *' : 'Paid from *'}
            {tiles}
          </div>
        )}
        <div className="grid2">
          <label className="fl">
            Amount ৳ *
            <input
              className="inp num"
              inputMode="numeric"
              autoFocus
              placeholder={kind === 'expense' ? 'e.g. 1500' : 'e.g. 25000'}
              value={amt}
              onChange={(e) => setAmt(e.target.value)}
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
        {kind === 'income' ? (
          <div className="fl">
            Source *
            <div className="am-src">
              {(Object.keys(INCOME_CATEGORIES) as IncomeCategory[]).map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`am-s ${cat === c ? 'on' : ''}`}
                  onClick={() => setCat(c)}
                >
                  <i>
                    <Icon name={INCOME_META[c][0]} />
                  </i>
                  <span>
                    <b>{INCOME_CATEGORIES[c].label}</b>
                    <small>{INCOME_META[c][1]}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : kind === 'expense' ? (
          <div className="fl">
            Category *
            <div className="am-src ex-src">
              {(Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`am-s ${cat === c ? 'on' : ''}`}
                  onClick={() => setCat(c)}
                >
                  <i>
                    <Icon name={EXPENSE_META[c][0]} />
                  </i>
                  <span>
                    <b>{EXPENSE_CATEGORIES[c].label}</b>
                    <small>{EXPENSE_META[c][1]}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <label className="fl">
          Note
          <input
            className="inp"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              kind === 'income'
                ? 'e.g. Steadfast payout 3 Dec'
                : kind === 'expense'
                  ? 'e.g. Tape and poly bags'
                  : 'e.g. Cash out from bKash'
            }
          />
        </label>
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
