'use client';

import {
  type AccountsPlan,
  type AccountsYear,
  type AccountTransaction,
  CUSTOM_CATEGORY_MAX,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type LoanRow,
  type MoneyAccount,
  SYSTEM_EXPENSE_CATEGORIES,
  customCategoryKey,
  isMonthLocked,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import {
  loadYear,
  saveExpenseCategories,
  setMonthLock,
  uploadAccountsPhoto,
} from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '../demo-icon';
import { tk } from '../panel/fmt';
import { Modal, ToastProvider, useToast } from '../panel/panel-ui';
import { dayLong, entryDesc, monthLabel, plural } from './ac-bits';
import { printArea } from './ac-print';
import { EntryModal } from './entry-modal';

function ErrorLine({ error }: { error: string }) {
  return error ? (
    <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
      <Icon name="alert" />
      <span>{error}</span>
    </div>
  ) : null;
}

// ---------------------------------------------------------------- delete question

/**
 * "Delete this …?" (demo delAsk): a bin, the question, what it is, "This can't be undone." and
 * a red button. `run` returns an error message, or null when it was deleted.
 */
export function DelAsk({
  title,
  text,
  rows,
  note,
  button = 'Delete',
  run,
  onClose,
}: {
  title: string;
  text: ReactNode;
  rows?: [string, string][];
  note?: string;
  button?: string;
  run: () => Promise<string | null>;
  onClose: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return (
    <Modal
      title={title}
      size="sm"
      bare
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn danger-s"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const e = await run();
                if (e) setError(e);
              })
            }
          >
            <Icon name="trash" />
            {button}
          </button>
        </>
      }
    >
      <div className="lw">
        <span className="lw-i del">
          <Icon name="trash" />
        </span>
        <h3>{title}</h3>
        <p>{text}</p>
        {rows?.length ? (
          <div className="dl-box">
            {rows.map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b className={v.includes('৳') ? 'num' : undefined}>{v}</b>
              </div>
            ))}
          </div>
        ) : null}
        {error ? (
          <ErrorLine error={error} />
        ) : (
          <p className="small muted">{note ?? 'This can’t be undone.'}</p>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- month lock

/** Past months lock by themselves (demo lockBtn / lockBar). */
export function useMonthLock(month: string, current: string, plan: AccountsPlan) {
  return { past: month < current, locked: isMonthLocked(month, current, plan.unlocked) };
}

/** "Unlock month" / "Lock again" (only for a past month). */
export function LockButton({
  month,
  current,
  plan,
}: {
  month: string;
  current: string;
  plan: AccountsPlan;
}) {
  return (
    <ToastProvider>
      <LockButtonInner month={month} current={current} plan={plan} />
    </ToastProvider>
  );
}

function LockButtonInner({
  month,
  current,
  plan,
}: {
  month: string;
  current: string;
  plan: AccountsPlan;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const { past, locked } = useMonthLock(month, current, plan);
  if (!past) return null;
  return (
    <button
      type="button"
      className="btn"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await setMonthLock(month, !locked);
          if (!r.ok) return toast(r.error);
          toast(locked ? `${monthLabel(month)} unlocked` : `${monthLabel(month)} locked`);
          router.refresh();
        })
      }
    >
      <Icon name={locked ? 'unlock' : 'lock'} />
      {locked ? 'Unlock month' : 'Lock again'}
    </button>
  );
}

export function LockBar({
  month,
  current,
  plan,
}: {
  month: string;
  current: string;
  plan: AccountsPlan;
}) {
  const { past, locked } = useMonthLock(month, current, plan);
  if (!past) return null;
  return locked ? (
    <div className="bk-lock">
      <Icon name="lock" />
      <span>
        <b>{monthLabel(month)} is locked.</b> Past months lock by themselves, so old entries
        can&apos;t be added, changed or deleted by mistake. Click <b>Unlock month</b> if you need to
        fix something.
      </span>
    </div>
  ) : (
    <div className="bk-lock open">
      <Icon name="unlock" />
      <span>
        <b>{monthLabel(month)} is unlocked.</b> You can fix entries now. Click <b>Lock again</b>{' '}
        when you are done.
      </span>
    </div>
  );
}

/**
 * "<Month> is locked" (demo lockWarn): shown instead of opening an edit / delete / pay pop-up for
 * a locked month, with a button that unlocks it.
 */
export function LockWarn({ month, onClose }: { month: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return (
    <Modal
      title={`${monthLabel(month)} is locked`}
      size="sm"
      bare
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
            onClick={() =>
              start(async () => {
                const r = await setMonthLock(month, false);
                if (!r.ok) return setError(r.error);
                toast(`${monthLabel(month)} unlocked`);
                onClose();
                router.refresh();
              })
            }
          >
            <Icon name="unlock" />
            Unlock {monthLabel(month)}
          </button>
        </>
      }
    >
      <div className="lw">
        <span className="lw-i">
          <Icon name="lock" />
        </span>
        <h3>{monthLabel(month)} is locked</h3>
        <p>
          Entries in a locked month can&apos;t be added, changed or deleted. Past months lock by
          themselves so old records stay safe.
        </p>
        <p className="small muted">
          Need to fix something? Unlock the month first, make the change, then lock it again.
        </p>
        <ErrorLine error={error} />
      </div>
    </Modal>
  );
}

/**
 * The demo's lockGuard for buttons that open a pop-up: `guard(date, open)` runs `open` unless the
 * date's month is locked, in which case it shows LockWarn. Render `warn` once.
 */
export function useLockGuard(current: string, plan: AccountsPlan | undefined) {
  const [month, setMonth] = useState<string | null>(null);
  const guard = (date: string, open: () => void) => {
    const m = date.slice(0, 7);
    if (plan && isMonthLocked(m, current.slice(0, 7), plan.unlocked)) setMonth(m);
    else open();
  };
  const warn = month ? <LockWarn month={month} onClose={() => setMonth(null)} /> : null;
  return { guard, warn };
}

// ---------------------------------------------------------------- low balance

/**
 * The demo's balGuard: paying more than the account holds shows "<Account> has only ৳X" and turns
 * the save button into "Save anyway"; the second click goes through. `stop()` returns true while
 * the warning is being shown for the first time.
 */
export function useBalanceGuard(account: MoneyAccount | undefined, amount: number) {
  const [shown, setShown] = useState('');
  const has = account?.balance ?? 0;
  const key = `${account?.id ?? ''}|${amount}`;
  const short = !!account && amount > has;
  const on = short && shown === key;
  return {
    on,
    stop: () => {
      if (!short || shown === key) return false;
      setShown(key);
      return true;
    },
    warning: on ? (
      <div className="bal-w" style={{ margin: 0 }}>
        <Icon name="alert" />
        <span>
          <b>
            {account?.name} has only {tk(has)}.
          </b>{' '}
          After this it will show −{tk(amount - has)}. Check the amount or pick another account. If
          it is right, click <b>Save anyway</b>.
        </span>
      </div>
    ) : null,
  };
}

// ---------------------------------------------------------------- photos

/** Phone photos are big: draw them at most 1600 px wide as JPEG before uploading. */
async function shrink(file: File): Promise<File> {
  if (file.size < 900_000 || !file.type.startsWith('image/')) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

/** Upload a receipt / profile photo; gives back its /uploads/accounts/… path. */
export async function uploadPhoto(
  file: File,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const form = new FormData();
  form.set('image', await shrink(file));
  const r = await uploadAccountsPhoto(form);
  return r.ok ? { ok: true, path: r.data } : r;
}

/** A label-button that picks and uploads a photo (demo data-acph). */
export function PhotoPick({
  label,
  className = 'btn sm',
  onPicked,
  onError,
}: {
  label: ReactNode;
  className?: string;
  onPicked: (path: string) => void;
  onError: (error: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label className={className} aria-busy={busy}>
      <Icon name="image" />
      {busy ? 'Uploading…' : label}
      <input
        type="file"
        accept="image/*"
        hidden
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setBusy(true);
          const r = await uploadPhoto(file);
          setBusy(false);
          if (r.ok) onPicked(r.path);
          else onError(r.error);
        }}
      />
    </label>
  );
}

/** A person's uploaded photo, else the cartoon avatar (demo acPhoto / avatar). */
export function PersonPhoto({
  name,
  photo,
  size,
}: {
  name: string;
  photo?: string | null;
  size: number;
}) {
  return photo ? (
    <img className="ac-ph" src={photo} alt="" style={{ width: size, height: size }} />
  ) : (
    <span
      className="ac-ph ini"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {name
        .split(' ')
        .map((w) => w[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
}

/** Receipt photo of an entry (demo openAcPhoto). */
export function ReceiptModal({ t, onClose }: { t: AccountTransaction; onClose: () => void }) {
  if (!t.receipt) return null;
  return (
    <Modal
      title="Receipt"
      subtitle={`${entryDesc(t)} · ${tk(t.amount)} · ${dayLong(t.date)}`}
      size="mid"
      onClose={onClose}
      footer={
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      }
    >
      <div style={{ textAlign: 'center' }}>
        {}
        <img
          src={t.receipt}
          alt="Receipt"
          style={{
            maxWidth: '100%',
            maxHeight: '70vh',
            borderRadius: 10,
            border: '1px solid var(--line)',
          }}
        />
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- expense categories

/** Expenses → Categories (demo openAcCats). */
export function CategoriesButton({
  plan,
  use,
  className,
  children,
}: {
  plan: AccountsPlan;
  use: Record<string, number>;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <ToastProvider>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open ? <CategoriesModal plan={plan} use={use} onClose={() => setOpen(false)} /> : null}
    </ToastProvider>
  );
}

function CategoriesModal({
  plan,
  use,
  onClose,
}: {
  plan: AccountsPlan;
  use: Record<string, number>;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState<string[]>(plan.customExpenses ?? []);
  const [hidden, setHidden] = useState<string[]>(plan.hiddenExpenses ?? []);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const builtIn = (Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).filter(
    (k) => !SYSTEM_EXPENSE_CATEGORIES.includes(k) && !hidden.includes(k),
  );
  const rows = [
    ...builtIn
      .filter((k) => k !== 'utilities' || (use[k] ?? 0) > 0)
      .map((k) => ({ key: k, label: EXPENSE_CATEGORIES[k].label, custom: false })),
    ...custom.map((n) => ({ key: customCategoryKey(n), label: n, custom: true })),
  ];
  const save = (nextCustom: string[], nextHidden: string[], msg: string) =>
    start(async () => {
      const r = await saveExpenseCategories(nextCustom, nextHidden);
      if (!r.ok) return setError(r.error);
      setError('');
      setCustom(nextCustom);
      setHidden(nextHidden);
      toast(msg);
      router.refresh();
    });
  const add = () => {
    const n = name.replace(/\s+/g, ' ').trim();
    if (!n) return;
    if (rows.some((r) => r.label.toLowerCase() === n.toLowerCase()))
      return setError(`"${n}" is already on the list.`);
    setName('');
    save([...custom, n], hidden, `${n} added`);
  };
  return (
    <Modal
      title="Expense categories"
      subtitle="Pick one when you add an expense"
      onClose={onClose}
      footer={
        <button type="button" className="btn primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="cat-list">
          {rows.map((c) => {
            const used = use[c.key] ?? 0;
            return (
              <div className="cat-r" key={c.key}>
                <span>{c.label}</span>
                <small className="muted">{plural(used, 'entry', 'entries')}</small>
                {used ? null : (
                  <button
                    type="button"
                    className="ibtn sm red"
                    aria-label="Remove"
                    disabled={pending}
                    onClick={() =>
                      c.custom
                        ? save(
                            custom.filter((x) => x !== c.label),
                            hidden,
                            `${c.label} removed`,
                          )
                        : save(custom, [...hidden, c.key], `${c.label} removed`)
                    }
                  >
                    <Icon name="x" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <input
            className="inp"
            value={name}
            maxLength={CUSTOM_CATEGORY_MAX}
            placeholder="e.g. Office cleaning"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="btn" disabled={pending} onClick={add}>
            <Icon name="plus" />
            Add
          </button>
        </div>
        {hidden.length ? (
          <button
            type="button"
            className="linkbtn small"
            style={{ alignSelf: 'flex-start' }}
            disabled={pending}
            onClick={() => save(custom, [], 'Removed categories are back')}
          >
            Bring back removed categories ({hidden.length})
          </button>
        ) : null}
        <small className="muted">A category that has entries can&apos;t be removed.</small>
        <ErrorLine error={error} />
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- loans

/** Income → Loans (demo acLoansCard): money borrowed per lender and what is left to pay back. */
export function LoansCard(props: {
  loans: LoanRow[];
  accounts: MoneyAccount[];
  today: string;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Loans {...props} />
    </ToastProvider>
  );
}

function Loans({
  loans,
  accounts,
  today,
  manage,
}: {
  loans: LoanRow[];
  accounts: MoneyAccount[];
  today: string;
  manage: boolean;
}) {
  const [dialog, setDialog] = useState<{ kind: 'take' } | { kind: 'repay'; name: string } | null>(
    null,
  );
  const list = loans.filter((x) => x.got || x.paid);
  const open = list.filter((x) => x.left > 0);
  const total = open.reduce((n, x) => n + x.left, 0);
  const active = accounts.filter((a) => a.isActive);
  const bank = active.find((a) => a.kind === 'bank')?.id;
  const repayTo = dialog?.kind === 'repay' ? loans.find((x) => x.name === dialog.name) : undefined;
  return (
    <div className="card dc">
      <div className="dc-h">
        <h3>Loans</h3>
        {manage ? (
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn sm" onClick={() => setDialog({ kind: 'take' })}>
              <Icon name="plus" />
              Loan taken
            </button>
            {open.length ? (
              <button
                type="button"
                className="btn sm"
                onClick={() => setDialog({ kind: 'repay', name: open[0]?.name ?? '' })}
              >
                <Icon name="undo" />
                Repay
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {list.length ? (
        <>
          <div className="ln-top">
            <small>Still to pay back</small>
            <b className="num">{tk(total)}</b>
          </div>
          <div className="ln-list">
            {list.map((x) => (
              <div className={`ln-r ${x.left <= 0 ? 'done' : ''}`} key={x.name}>
                <span>
                  <b>{x.name}</b>
                  <small>
                    Took {tk(x.got)} · paid {tk(x.paid)}
                  </small>
                </span>
                <span className="ln-bar">
                  <u style={{ width: `${x.got ? Math.min(100, (x.paid / x.got) * 100) : 0}%` }}></u>
                </span>
                {x.left > 0 ? (
                  <>
                    <b className="num">{tk(x.left)}</b>
                    {manage ? (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => setDialog({ kind: 'repay', name: x.name })}
                      >
                        Repay
                      </button>
                    ) : (
                      <span></span>
                    )}
                  </>
                ) : (
                  <span className="ln-ok">
                    <Icon name="check" />
                    Paid off
                  </span>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="empty" style={{ padding: '14px 0' }}>
          No loans. When you borrow money, add it with &quot;Loan taken&quot;.
        </div>
      )}
      {dialog?.kind === 'take' ? (
        <EntryModal
          kind="income"
          category="loan"
          accounts={active}
          account={bank}
          today={today}
          lenders={loans.map((x) => x.name)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === 'repay' ? (
        <EntryModal
          kind="expense"
          category="loan_repay"
          title="Repay loan"
          subtitle="Money you paid back · not counted as a business expense"
          accounts={active}
          account={bank}
          amount={repayTo && repayTo.left > 0 ? repayTo.left : undefined}
          party={dialog.name}
          today={today}
          lenders={loans.map((x) => x.name)}
          loanInfo={loans}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- year report

/** Overview → Year report (demo openAcYear). */
export function YearReportButton({
  storeName,
  className,
  children,
}: {
  storeName: string;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open ? <YearModal storeName={storeName} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function YearModal({ storeName, onClose }: { storeName: string; onClose: () => void }) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState<AccountsYear | null>(null);
  const [error, setError] = useState('');
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    void loadYear(year).then((r) => {
      if (!live) return;
      if (r.ok) {
        setData(r.data);
        setError('');
      } else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [year]);
  const rows = data?.months ?? [];
  const T = (k: 'income' | 'expense' | 'stock' | 'salary' | 'withdrawal' | 'repay') =>
    rows.reduce((n, r) => n + r[k], 0);
  const out = (r: AccountsYear['months'][number]) =>
    r.expense + r.stock + r.salary + r.withdrawal + r.repay;
  const totalOut = rows.reduce((n, r) => n + out(r), 0);
  const net = T('income') - totalOut;
  const c = (v: number) => (v ? tk(v) : '—');
  const exT = (data?.expenses ?? []).reduce((n, x) => n + x.amount, 0);
  const inT = (data?.incomes ?? []).reduce((n, x) => n + x.amount, 0);
  const y = data?.year ?? year;
  return (
    <Modal
      title="Year report"
      subtitle={`All your entries for ${y}`}
      size="wide"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!data}
            onClick={() => printArea(paper.current, true)}
          >
            <Icon name="print" />
            Print / PDF
          </button>
        </>
      }
    >
      <div className="row" style={{ gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          className="ibtn"
          aria-label="Previous year"
          disabled={!data || y <= data.firstYear}
          onClick={() => setYear(y - 1)}
        >
          ‹
        </button>
        <b className="ac-mon">{y}</b>
        <button
          type="button"
          className="ibtn"
          aria-label="Next year"
          disabled={!data || y >= data.currentYear}
          onClick={() => setYear(y + 1)}
        >
          ›
        </button>
      </div>
      <ErrorLine error={error} />
      {data ? (
        <div className="rk-paper" ref={paper}>
          <div className="cbp">
            <div className="slp-h">
              <div className="slp-logo">
                <svg viewBox="0 0 40 40" aria-hidden="true">
                  <text
                    x="20"
                    y="21"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="Figtree, Inter, Arial, sans-serif"
                    fontWeight="800"
                    fontSize="21"
                    fill="#fff"
                  >
                    {(storeName.trim()[0] ?? 'E').toUpperCase()}
                  </text>
                </svg>
              </div>
              <div>
                <b>{storeName}</b>
                <small>Year report · {y}</small>
              </div>
            </div>
            <div className="ssh-sum">
              <div>
                <small>Money in</small>
                <b className="in">{tk(T('income'))}</b>
              </div>
              <div>
                <small>Money out</small>
                <b>{tk(totalOut)}</b>
              </div>
              <div>
                <small>{net >= 0 ? 'Saved in the year' : 'Spent more than came in'}</small>
                <b>{tk(Math.abs(net))}</b>
              </div>
              <div className="cl">
                <small>Money now</small>
                <b>{tk(rows.at(-1)?.balance ?? 0)}</b>
              </div>
            </div>
            <table className="cbp-t yr-t">
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="r">Money in</th>
                  <th className="r">Expenses</th>
                  <th className="r">Product purchase</th>
                  <th className="r">Salary</th>
                  <th className="r">Owner withdrawal</th>
                  <th className="r">Loan repaid</th>
                  <th className="r">Saved</th>
                  <th className="r">Money at month end</th>
                </tr>
              </thead>
              <tbody>
                {rows.length ? (
                  rows.map((r) => {
                    const n = r.income - out(r);
                    return (
                      <tr key={r.key}>
                        <td>
                          <b>{r.label}</b>
                        </td>
                        <td className="r in">{c(r.income)}</td>
                        <td className="r">{c(r.expense)}</td>
                        <td className="r">{c(r.stock)}</td>
                        <td className="r">{c(r.salary)}</td>
                        <td className="r">{c(r.withdrawal)}</td>
                        <td className="r">{c(r.repay)}</td>
                        <td className="r" style={{ color: n >= 0 ? '#22865A' : '#C2414B' }}>
                          <b>
                            {n >= 0 ? '+' : '−'}
                            {tk(Math.abs(n))}
                          </b>
                        </td>
                        <td className="r">
                          <b>{tk(r.balance)}</b>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 18 }}>
                      No entries in {y}
                    </td>
                  </tr>
                )}
                <tr className="mt">
                  <td>Total {y}</td>
                  <td className="r">{tk(T('income'))}</td>
                  <td className="r">{tk(T('expense'))}</td>
                  <td className="r">{tk(T('stock'))}</td>
                  <td className="r">{tk(T('salary'))}</td>
                  <td className="r">{tk(T('withdrawal'))}</td>
                  <td className="r">{tk(T('repay'))}</td>
                  <td className="r">
                    {net >= 0 ? '+' : '−'}
                    {tk(Math.abs(net))}
                  </td>
                  <td></td>
                </tr>
              </tbody>
            </table>
            <div className="yr-2">
              {(
                [
                  ['Expenses by category', data.expenses, exT],
                  ['Money in by source', data.incomes, inT],
                ] as const
              ).map(([h, list, tot]) => (
                <div key={h}>
                  <h4>{h}</h4>
                  <table className="cbp-t">
                    <tbody>
                      {list.length ? (
                        list.map((x) => (
                          <tr key={x.label}>
                            <td>{x.label}</td>
                            <td className="r">{tk(x.amount)}</td>
                            <td className="r" style={{ color: '#6E6E78', width: 48 }}>
                              {tot ? Math.round((x.amount / tot) * 100) : 0}%
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td>—</td>
                        </tr>
                      )}
                      <tr className="mt">
                        <td>Total</td>
                        <td className="r">{tk(tot)}</td>
                        <td></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <div className="slp-sig">
              <span>Checked by</span>
              <span>Approved by</span>
            </div>
          </div>
        </div>
      ) : error ? null : (
        <div className="empty">Loading…</div>
      )}
    </Modal>
  );
}
