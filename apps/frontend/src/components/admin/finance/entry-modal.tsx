'use client';

import {
  type AccountTransaction,
  type AccountsPlan,
  DEFAULT_ACCOUNTS_PLAN,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  INCOME_CATEGORIES,
  type IncomeCategory,
  type LoanRow,
  type MoneyAccount,
  expenseCategoryChoices,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState, useTransition } from 'react';
import { recordEntry, removeEntry } from '@/app/admin/(panel)/accounts/actions';
import { loadOwnerTaken, updateEntry } from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon, type DemoIconName } from '../demo-icon';
import { tk } from '../panel/fmt';
import { Modal, ToastProvider, useToast } from '../panel/panel-ui';
import { AccLogo, monthLabel } from './ac-bits';
import { PhotoPick } from './ac-extras';
import { EXPENSE_META } from './expense-meta';

export type EntryKind = 'income' | 'expense' | 'transfer';

const INCOME_META: Record<IncomeCategory, [DemoIconName, string]> = {
  cod_payout: ['truck', 'Courier sent your COD money'],
  online_payment: ['phone', 'Customer paid by bKash, Nagad or card'],
  cash_sale: ['bag', 'Paid in cash at the office'],
  investment: ['wallet', 'Your own money put in'],
  loan: ['bank', 'Money you borrowed'],
  refund_received: ['undo', 'Money back from a supplier, courier or ads'],
  adjustment: ['calc', 'Fix a small mismatch'],
  other: ['plus', 'Anything else'],
};
const INCOME_TILES = Object.keys(INCOME_CATEGORIES) as IncomeCategory[];
const monthName = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? monthLabel(m).split(' ')[0] : '');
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
  plan,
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
  /** the shop's own / removed expense categories */
  plan?: AccountsPlan;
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
          plan={plan}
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
  subtitle,
  party,
  lenders,
  loanInfo,
  plan = DEFAULT_ACCOUNTS_PLAN,
  entry,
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
  subtitle?: string;
  /** lender of a loan / who it is paid back to */
  party?: string;
  /** names for the lender box */
  lenders?: string[];
  /** Repay loan: what each lender still has to get */
  loanInfo?: LoanRow[];
  plan?: AccountsPlan;
  /** edit this entry */
  entry?: AccountTransaction;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [acc, setAcc] = useState(
    entry?.account.id ?? account ?? pickAccount(accounts, kind === 'income' ? 'bank' : 'cash'),
  );
  const [to, setTo] = useState(
    entry?.toAccount?.id ??
      accounts.find((a) => a.id !== (account ?? pickAccount(accounts, 'bank')))?.id ??
      '',
  );
  const [cat, setCat] = useState(entry?.category ?? category ?? '');
  const [amt, setAmt] = useState(entry ? String(entry.amount) : amount ? String(amount) : '');
  const [date, setDate] = useState(entry?.date ?? today);
  const [text, setText] = useState(entry?.note ?? note ?? '');
  const [who, setWho] = useState(entry?.party ?? party ?? '');
  const [receipt, setReceipt] = useState<string | null>(entry?.receipt ?? null);
  const [askDelete, setAskDelete] = useState(false);
  // the account an entry was made on may be switched off since: keep it on the list
  const list =
    entry && !accounts.some((a) => a.id === entry.account.id)
      ? [...accounts, { ...entry.account, kind: 'cash', balance: 0 } as MoneyAccount]
      : accounts;
  const loan =
    (kind === 'income' && cat === 'loan') || (kind === 'expense' && cat === 'loan_repay');
  // Owner withdrawal (demo openAcWd): no category tiles, the salary / taken / left box
  const draw = kind === 'expense' && cat === 'withdrawal';
  const lender = loanInfo?.find((x) => x.name.toLowerCase() === who.trim().toLowerCase());
  const value = digits(amt);
  const month = date.slice(0, 7);
  const [taken, setTaken] = useState<{ month: string; amount: number } | null>(null);
  useEffect(() => {
    if (!draw || !/^\d{4}-\d{2}$/.test(month)) return;
    let live = true;
    void loadOwnerTaken(month).then((r) => {
      if (live && r.ok) setTaken({ month, amount: r.data });
    });
    return () => {
      live = false;
    };
  }, [draw, month]);
  const ownerSalary = plan.ownerSalary || 0;
  // this entry's own amount is already in "taken" when it is in the same month
  const prevDraw =
    entry && entry.category === 'withdrawal' && entry.date.slice(0, 7) === month ? entry.amount : 0;
  const drawTaken = taken && taken.month === month ? taken.amount - prevDraw : null;
  const drawLeft = drawTaken === null ? 0 : ownerSalary - drawTaken;
  const drawAfter = drawLeft - value;
  // money leaving an account: warn when it has less (demo balGuard)
  const chosen = list.find((a) => a.id === acc);
  const has =
    (chosen?.balance ?? 0) +
    (entry && entry.account.id === acc && entry.type !== 'income' ? entry.amount : 0);
  const key = `${acc}|${value}|${date}`;
  const [shown, setShown] = useState('');
  const overShown = shown === `over|${key}`;
  const balShown = shown === `bal|${key}`;
  // expense tiles: the shop's list, plus the entry's own category when it is no longer on it
  const expenseTiles = expenseCategoryChoices(plan);
  if (kind === 'expense' && cat && !expenseTiles.some((t) => t.key === cat) && cat !== 'loan_repay')
    expenseTiles.push({
      key: cat,
      label: entry?.categoryLabel ?? EXPENSE_CATEGORIES[cat as ExpenseCategory]?.label ?? cat,
      custom: !(cat in EXPENSE_CATEGORIES),
    });

  const save = () => {
    if (!value) return setError('Type the amount.');
    if (kind !== 'transfer' && !cat)
      return setError(kind === 'income' ? 'Pick where the money came from.' : 'Pick a category.');
    if (kind === 'transfer' && acc === to) return setError('Pick two different accounts.');
    if (loan && !who.trim())
      return setError(kind === 'income' ? 'Who gave the loan?' : 'Who was the loan paid to?');
    setError('');
    // first click shows the warning, a second click on "Save anyway" saves
    if (draw && ownerSalary && drawTaken !== null && drawAfter < 0 && !overShown && !balShown) {
      setShown(`over|${key}`);
      toast(
        `This is ${tk(-drawAfter)} over your salary for the month. Click Save anyway to continue.`,
      );
      return;
    }
    if (kind !== 'income' && value > has && !balShown) return setShown(`bal|${key}`);
    start(async () => {
      const body = {
        type: kind,
        date,
        amount: value,
        accountId: acc,
        toAccountId: kind === 'transfer' ? to : null,
        category: kind === 'transfer' ? null : cat,
        note: text.trim() || null,
        party: loan ? who.trim() : null,
        receipt: kind === 'expense' ? receipt : null,
      };
      const r = entry ? await updateEntry(entry.id, body) : await recordEntry(body);
      if (!r.ok) return setError(r.error);
      const name = (id: string) => list.find((a) => a.id === id)?.name ?? '';
      toast(
        entry
          ? 'Entry saved · balances updated'
          : kind === 'income'
            ? `${tk(value)} added to ${name(acc)}`
            : kind === 'expense'
              ? loan
                ? `${tk(value)} paid back to ${who.trim()}`
                : draw
                  ? `${tk(value)} withdrawal saved from ${name(acc)}`
                  : `Expense ${tk(value)} added`
              : `${tk(value)} moved from ${name(acc)} to ${name(to)}`,
      );
      onClose();
      router.refresh();
    });
  };
  const remove = () =>
    entry &&
    start(async () => {
      const r = await removeEntry(entry.id);
      if (!r.ok) return setError(r.error);
      toast('Entry deleted · balances updated');
      onClose();
      router.refresh();
    });

  const tiles = (
    <div className={`am-acc ${kind === 'expense' ? 'ex-acc' : ''}`}>
      {list.map((a) => (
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

  const heading = entry
    ? kind === 'income'
      ? 'Edit money added'
      : kind === 'expense'
        ? loan
          ? 'Edit loan repayment'
          : draw
            ? 'Edit owner withdrawal'
            : 'Edit expense'
        : 'Edit transfer'
    : (title ??
      (kind === 'income' ? 'Add money' : kind === 'expense' ? 'Add expense' : 'Transfer money'));
  const sub =
    subtitle ??
    (kind === 'income'
      ? 'Money that came into one of your accounts'
      : kind === 'expense'
        ? loan
          ? 'Money you paid back · not counted as a business expense'
          : draw
            ? 'Money you took from the business for yourself · not counted as a business expense'
            : 'Money that went out of one of your accounts'
        : 'Move money between your accounts · not counted as income or expense');

  return (
    <Modal
      title={heading}
      subtitle={sub}
      size={kind === 'transfer' ? 'md' : 'mid'}
      onClose={onClose}
      footer={
        <>
          {entry ? (
            askDelete ? (
              <button
                type="button"
                className="btn danger-s"
                style={{ marginRight: 'auto' }}
                disabled={pending}
                onClick={remove}
              >
                <Icon name="trash" />
                Yes, delete
              </button>
            ) : (
              <button
                type="button"
                className="btn red-t"
                style={{ marginRight: 'auto' }}
                onClick={() => setAskDelete(true)}
              >
                <Icon name="trash" />
                Delete
              </button>
            )
          ) : null}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn primary ${overShown || balShown ? 'warn-b' : ''}`}
            disabled={pending}
            onClick={save}
          >
            <Icon
              name={
                overShown || balShown ? 'alert' : kind === 'income' && !entry ? 'plus' : 'check'
              }
            />
            {overShown || balShown
              ? 'Save anyway'
              : entry
                ? 'Save'
                : kind === 'income'
                  ? 'Add money'
                  : kind === 'expense'
                    ? loan
                      ? 'Save repayment'
                      : draw
                        ? 'Save withdrawal'
                        : 'Add expense'
                    : 'Transfer'}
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
                {list.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="fl">
              To
              <select className="inp" value={to} onChange={(e) => setTo(e.target.value)}>
                {list.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="fl">
            {kind === 'income' ? 'Account *' : draw ? 'Taken from *' : 'Paid from *'}
            {tiles}
          </div>
        )}
        {draw ? (
          !ownerSalary ? (
            <div className="wd-h">No salary set for you yet · set it on Overview → Your salary</div>
          ) : drawTaken === null ? (
            <div className="wd-h">
              <span className="muted">Loading your salary for {monthName(month)}…</span>
            </div>
          ) : (
            <div className={`wd-h ${drawAfter < 0 ? 'bad' : ''}`}>
              <div>
                <small>Salary for {monthName(month)}</small>
                <b className="num">{tk(ownerSalary)}</b>
              </div>
              <div>
                <small>Already taken</small>
                <b className="num">{tk(drawTaken)}</b>
              </div>
              <div>
                <small>Left now</small>
                <b className="num">{tk(Math.max(0, drawLeft))}</b>
              </div>
              <div className="wd-after">
                <small>{drawAfter < 0 ? 'Over by' : 'Left after this'}</small>
                <b className="num">{tk(Math.abs(drawAfter))}</b>
              </div>
              {drawAfter < 0 ? (
                <p>
                  <Icon name="alert" />
                  This is {tk(-drawAfter)} more than your salary left for the month.
                </p>
              ) : null}
            </div>
          )
        ) : null}
        <div className="grid2">
          <label className="fl">
            Amount ৳ *
            <input
              className="inp num"
              inputMode="numeric"
              autoFocus
              placeholder={draw ? 'e.g. 10000' : kind === 'expense' ? 'e.g. 1500' : 'e.g. 25000'}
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
              {INCOME_TILES.filter((c) => c !== 'loan' || !entry || cat === 'loan').map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`am-s ${cat === c ? 'on' : ''}`}
                  onClick={() => {
                    // the lender and the courier share one field: start it empty on a switch
                    if (c !== cat && c === 'loan') setWho('');
                    setCat(c);
                  }}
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
        ) : kind === 'expense' && cat !== 'loan_repay' && !draw ? (
          <div className="fl">
            Category *
            <div className="am-src ex-src">
              {expenseTiles.map((c) => {
                const meta = EXPENSE_META[c.key as ExpenseCategory] ?? ['tag', 'Your category'];
                return (
                  <button
                    type="button"
                    key={c.key}
                    className={`am-s ${cat === c.key ? 'on' : ''}`}
                    onClick={() => setCat(c.key)}
                  >
                    <i>
                      <Icon name={meta[0]} />
                    </i>
                    <span>
                      <b>{c.label}</b>
                      <small>{meta[1]}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {loan ? (
          <label className="fl">
            {kind === 'income' ? 'Who gave the loan? *' : 'Paid to *'}
            <input
              className="inp"
              list="ac-lenders"
              value={who}
              onChange={(e) => setWho(e.target.value)}
              placeholder="e.g. Rahim bhai"
            />
            <datalist id="ac-lenders">
              {[...new Set(lenders ?? [])].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            {lender && kind === 'expense' && !entry ? (
              <small className="muted">
                Took {tk(lender.got)} · paid back {tk(lender.paid)} · <b>{tk(lender.left)} left</b>
              </small>
            ) : null}
          </label>
        ) : null}
        <div
          className={kind === 'expense' && !loan && !draw ? 'grid2' : undefined}
          style={{ alignItems: 'end' }}
        >
          <label className="fl">
            Note
            <input
              className="inp"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                kind === 'income'
                  ? 'e.g. Steadfast payout 3 Dec'
                  : draw
                    ? 'e.g. Family expense, house rent'
                    : kind === 'expense'
                      ? 'e.g. Tape and poly bags'
                      : 'e.g. Cash out from bKash'
              }
            />
          </label>
          {kind === 'expense' && !loan && !draw ? (
            <div className="fl">
              <span>
                Receipt photo <small className="muted">(optional)</small>
              </span>
              <div className="exp-ph">
                {receipt ? (
                  <>
                    {}
                    <img src={receipt} alt="Receipt" />
                    <button type="button" className="btn sm" onClick={() => setReceipt(null)}>
                      <Icon name="trash" />
                      Remove
                    </button>
                  </>
                ) : (
                  <PhotoPick label="Add receipt photo" onPicked={setReceipt} onError={setError} />
                )}
              </div>
            </div>
          ) : null}
        </div>
        {balShown ? (
          <div className="bal-w" style={{ margin: 0 }}>
            <Icon name="alert" />
            <span>
              <b>
                {chosen?.name ?? 'This account'} has only {tk(has)}.
              </b>{' '}
              After this it will show −{tk(value - has)}. Check the amount or pick another account.
              If it is right, click <b>Save anyway</b>.
            </span>
          </div>
        ) : null}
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
