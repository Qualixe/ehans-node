'use client';

import {
  BILL_KINDS,
  type BillInput,
  type BillKind,
  type EmployeeInput,
  type MoneyAccount,
  type PayrollBill,
  type PayrollEmployee,
  type PayrollMonth,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  deleteBill,
  deleteBillPayment,
  deleteEmployee,
  deleteSalaryPayment,
  payBill,
  paySalary,
  saveBill,
  saveEmployee,
} from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '../demo-icon';
import { Avatar, fmtPhone, Modal, tk, ToastProvider, useToast } from '../panel/panel-ui';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const mLabel = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const mShift = (m: string, n: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const dd = (day: string) =>
  new Date(`${day}T12:00:00+06:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Dhaka',
  });
const num = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

function ErrorBox({ error }: { error: string | null }) {
  return error ? (
    <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
      <Icon name="alert" />
      <span>{error}</span>
    </div>
  ) : null;
}

export function SalaryScreen(props: {
  data: PayrollMonth;
  accounts: MoneyAccount[];
  today: string;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

type Dialog =
  | { kind: 'employee'; e: PayrollEmployee | null }
  | { kind: 'pay'; e: PayrollEmployee; pay: 'salary' | 'advance' }
  | { kind: 'bill'; b: PayrollBill | null }
  | { kind: 'billPay'; b: PayrollBill }
  | null;

/** Accounts → Salary & bills (client's final demo pageSalary). */
function Screen({
  data,
  accounts,
  today,
  manage,
}: {
  data: PayrollMonth;
  accounts: MoneyAccount[];
  today: string;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const m = data.month;
  const E = data.employees;
  const B = data.bills;
  const active = accounts.filter((a) => a.isActive);
  const salTot = E.reduce((n, r) => n + r.salary, 0);
  const advTot = E.reduce((n, r) => n + r.advances, 0);
  const salPaid = E.reduce((n, r) => n + r.paid, 0);
  const salLeft = E.reduce((n, r) => n + r.left, 0);
  const billTot = B.reduce((n, x) => n + Math.max(x.amount, x.paid), 0);
  const billPaid = B.reduce((n, x) => n + x.paid, 0);
  const billLeft = B.reduce((n, x) => n + (x.paid ? 0 : x.amount), 0);
  const status = (left: number, any: number): [string, string] =>
    left <= 0 ? ['Paid', 't-confirmed'] : any ? ['Partly paid', 't-hold'] : ['Not paid', 't-new'];
  const done = (msg: string) => {
    setDialog(null);
    toast(msg);
    router.refresh();
  };
  const go = (to: string) => `/admin/accounts/salary?month=${to}`;
  const right = { textAlign: 'right' } as const;

  return (
    <div className="rep">
      <div className="rep-head">
        <div className="row" style={{ gap: 10 }}>
          <Link className="ibtn" href={go(mShift(m, -1))} aria-label="Previous month">
            ‹
          </Link>
          <div>
            <h2 className="dash-h" style={{ minWidth: 170 }}>
              {mLabel(m)}
            </h2>
            <div className="small muted">
              {m === data.current ? 'This month' : m < data.current ? 'Past month' : 'Next month'}
            </div>
          </div>
          {m < mShift(data.current, 1) ? (
            <Link className="ibtn" href={go(mShift(m, 1))} aria-label="Next month">
              ›
            </Link>
          ) : null}
          {m !== data.current ? (
            <Link className="btn sm" href={go(data.current)}>
              Back to this month
            </Link>
          ) : null}
        </div>
        {manage ? (
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => setDialog({ kind: 'bill', b: null })}
            >
              <Icon name="plus" />
              Add bill
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => setDialog({ kind: 'employee', e: null })}
            >
              <Icon name="plus" />
              Add employee
            </button>
          </div>
        ) : null}
      </div>
      <div className="top3">
        <div className="card t3">
          <span>Monthly cost</span>
          <b className="num">{tk(salTot + billTot)}</b>
          <small>
            Salary {tk(salTot)} + bills {tk(billTot)}
          </small>
        </div>
        <div className="card t3">
          <span>Advance given</span>
          <b className="num">{tk(advTot)}</b>
          <small>
            {E.filter((r) => r.advances).length} of {E.length} employees took advance
          </small>
        </div>
        <div className="card t3">
          <span>Paid so far</span>
          <b className="num" style={{ color: 'var(--ok)' }}>
            {tk(advTot + salPaid + billPaid)}
          </b>
          <small>Advance + salary + bills</small>
        </div>
        <div className="card t3 dark">
          <span>Still to pay</span>
          <b className="num">{tk(salLeft + billLeft)}</b>
          <small>
            Salary {tk(salLeft)} · bills {tk(billLeft)}
          </small>
        </div>
      </div>

      <div className="card dc">
        <div className="dc-h">
          <h3>Employee salary</h3>
          <span className="small muted">Advance is cut from the same month&apos;s salary</span>
        </div>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Employee</th>
                <th style={right}>Salary</th>
                <th style={right}>Advance</th>
                <th style={right}>Salary paid</th>
                <th style={right}>Left to pay</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {E.length ? (
                E.map((r) => {
                  const [sl, sc] = status(r.left, r.advances + r.paid);
                  const adv = r.payments.filter((p) => p.kind === 'advance');
                  const sal = r.payments.filter((p) => p.kind === 'salary');
                  return (
                    <tr key={r.id}>
                      <td>
                        <div className="row" style={{ gap: 10 }}>
                          <Avatar name={r.name} size={34} />
                          <div style={{ minWidth: 0 }}>
                            <button
                              type="button"
                              className="linkname"
                              disabled={!manage}
                              onClick={() => setDialog({ kind: 'employee', e: r })}
                            >
                              {r.name}
                            </button>
                            {r.isActive ? null : <span className="small muted"> · left</span>}
                            <div className="small muted">
                              {[r.role, r.phone ? fmtPhone(r.phone) : null]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="num" style={right}>
                        <b>{tk(r.salary)}</b>
                      </td>
                      <td className="num" style={right}>
                        {r.advances ? (
                          <>
                            <b>{tk(r.advances)}</b>
                            <div className="small muted">
                              {adv.map((p) => dd(p.date)).join(', ')}
                            </div>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="num" style={right}>
                        {r.paid ? (
                          <>
                            <b>{tk(r.paid)}</b>
                            <div className="small muted">
                              {sal.map((p) => dd(p.date)).join(', ')}
                            </div>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="num" style={right}>
                        <b style={{ color: r.left ? 'var(--ink)' : 'var(--muted)' }}>
                          {tk(r.left)}
                        </b>
                        {r.over ? (
                          <div className="small" style={{ color: 'var(--bad)' }}>
                            {tk(r.over)} paid extra
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span className={`pill ${sc}`}>
                          <span className="dot"></span>
                          {sl}
                        </span>
                      </td>
                      <td>
                        {manage ? (
                          <div className="acts" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => setDialog({ kind: 'pay', e: r, pay: 'advance' })}
                            >
                              Advance
                            </button>
                            <button
                              type="button"
                              className={`btn sm ${r.left ? 'dark-b' : ''}`}
                              onClick={() => setDialog({ kind: 'pay', e: r, pay: 'salary' })}
                            >
                              {r.left ? `Pay ${tk(r.left)}` : 'Details'}
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty">No employees yet.</div>
                  </td>
                </tr>
              )}
              {E.length ? (
                <tr className="tot">
                  <td>Total · {E.length} employees</td>
                  <td className="num" style={right}>
                    {tk(salTot)}
                  </td>
                  <td className="num" style={right}>
                    {tk(advTot)}
                  </td>
                  <td className="num" style={right}>
                    {tk(salPaid)}
                  </td>
                  <td className="num" style={right}>
                    {tk(salLeft)}
                  </td>
                  <td colSpan={2}></td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card dc">
        <div className="dc-h">
          <h3>Office rent &amp; bills</h3>
          <span className="small muted">
            Electricity changes every month: type the real amount when you pay
          </span>
        </div>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Bill</th>
                <th style={right}>Usual amount</th>
                <th style={right}>Paid this month</th>
                <th>Paid on</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {B.length ? (
                B.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <button
                        type="button"
                        className="linkname"
                        disabled={!manage}
                        onClick={() => setDialog({ kind: 'bill', b: x })}
                      >
                        {x.name}
                      </button>
                      <div className="small muted">
                        {BILL_KINDS[x.kind]}
                        {x.isActive ? '' : ' · stopped'}
                      </div>
                    </td>
                    <td className="num muted" style={right}>
                      {tk(x.amount)}
                    </td>
                    <td className="num" style={right}>
                      {x.paid ? <b>{tk(x.paid)}</b> : <span className="muted">—</span>}
                    </td>
                    <td className="small">
                      {x.payments.length ? (
                        x.payments.map((p) => (
                          <div key={p.id}>
                            {dd(p.date)} · {p.account}
                          </div>
                        ))
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <span className={`pill ${x.paid ? 't-confirmed' : 't-new'}`}>
                        <span className="dot"></span>
                        {x.paid ? 'Paid' : 'Not paid'}
                      </span>
                    </td>
                    <td>
                      {manage ? (
                        <div className="acts" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className={`btn sm ${x.paid ? '' : 'dark-b'}`}
                            onClick={() => setDialog({ kind: 'billPay', b: x })}
                          >
                            {x.paid ? 'Details' : 'Pay'}
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">No bills yet.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Every payment here is added to Expenses automatically, so Profit &amp; loss, Bank &amp; cash
        and Reports count it.
      </p>

      {dialog?.kind === 'employee' ? (
        <EmployeeModal
          e={dialog.e}
          accounts={active}
          onClose={() => setDialog(null)}
          onDone={(msg) => done(msg)}
        />
      ) : null}
      {dialog?.kind === 'pay' ? (
        <PayModal
          title={`${dialog.pay === 'advance' ? 'Give advance' : 'Salary'} · ${dialog.e.name}`}
          subtitle={`${mLabel(m)} · monthly salary ${tk(dialog.e.salary)}`}
          summary={[
            ['Salary', dialog.e.salary],
            ['− Advance', dialog.e.advances],
            ['− Already paid', dialog.e.paid],
            ['= Left to pay', dialog.e.left],
          ]}
          payments={dialog.e.payments.map((p) => ({
            id: p.id,
            tag: p.kind === 'advance' ? 'Advance' : 'Salary',
            text: `${dd(p.date)} · ${p.account}${p.note ? ` · ${p.note}` : ''}`,
            amount: p.amount,
          }))}
          defaultAmount={dialog.pay === 'salary' ? dialog.e.left : 0}
          defaultAccount={dialog.e.accountId}
          accounts={active}
          today={today}
          button={dialog.pay === 'advance' ? 'Give advance' : 'Pay salary'}
          hideForm={dialog.pay === 'salary' && !dialog.e.left}
          onRemove={deleteSalaryPayment}
          onPay={(input) => paySalary(dialog.e.id, { ...input, month: m, kind: dialog.pay })}
          onClose={() => setDialog(null)}
          onDone={(msg) => done(msg)}
        />
      ) : null}
      {dialog?.kind === 'bill' ? (
        <BillModal b={dialog.b} onClose={() => setDialog(null)} onDone={(msg) => done(msg)} />
      ) : null}
      {dialog?.kind === 'billPay' ? (
        <PayModal
          title={`Pay ${dialog.b.name}`}
          subtitle={mLabel(m)}
          summary={null}
          payments={dialog.b.payments.map((p) => ({
            id: p.id,
            tag: 'Paid',
            text: `${dd(p.date)} · ${p.account}${p.note ? ` · ${p.note}` : ''}`,
            amount: p.amount,
          }))}
          defaultAmount={dialog.b.paid ? 0 : dialog.b.amount}
          defaultAccount={null}
          accounts={active}
          today={today}
          button={dialog.b.paid ? 'Add another payment' : 'Mark as paid'}
          hideForm={false}
          onRemove={deleteBillPayment}
          onPay={(input) => payBill(dialog.b.id, { ...input, month: m })}
          onClose={() => setDialog(null)}
          onDone={(msg) => done(msg)}
        />
      ) : null}
    </div>
  );
}

function PayModal({
  title,
  subtitle,
  summary,
  payments,
  defaultAmount,
  defaultAccount,
  accounts,
  today,
  button,
  hideForm,
  onRemove,
  onPay,
  onClose,
  onDone,
}: {
  title: string;
  subtitle: string;
  summary: [string, number][] | null;
  payments: { id: string; tag: string; text: string; amount: number }[];
  defaultAmount: number;
  defaultAccount: string | null;
  accounts: MoneyAccount[];
  today: string;
  button: string;
  hideForm: boolean;
  onRemove: (id: string) => Promise<{ ok: true; data: null } | { ok: false; error: string }>;
  onPay: (input: {
    amount: number;
    date: string;
    accountId: string;
    note: string | null;
  }) => Promise<{ ok: true; data: null } | { ok: false; error: string }>;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [amount, setAmount] = useState(defaultAmount ? String(defaultAmount) : '');
  const [date, setDate] = useState(today);
  const [accountId, setAccountId] = useState(
    (defaultAccount && accounts.some((a) => a.id === defaultAccount) ? defaultAccount : null) ??
      accounts[0]?.id ??
      '',
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {hideForm ? 'Close' : 'Cancel'}
          </button>
          {hideForm ? null : (
            <button
              type="button"
              className="btn primary"
              disabled={pending}
              onClick={() => {
                const a = num(amount);
                if (!a) return setError('Type the amount.');
                if (!accountId) return setError('Choose the account it was paid from.');
                start(async () => {
                  const r = await onPay({ amount: a, date, accountId, note: note.trim() || null });
                  if (!r.ok) return setError(r.error);
                  onDone(`${tk(a)} paid`);
                });
              }}
            >
              <Icon name="check" />
              {button}
            </button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ErrorBox error={error} />
        {summary ? (
          <div className="pay-sum">
            {summary.map(([l, v], i) => (
              <div key={l} className={i === summary.length - 1 ? 'ps-left' : undefined}>
                <span>{l}</span>
                <b className="num">{tk(v)}</b>
              </div>
            ))}
          </div>
        ) : null}
        {payments.length ? (
          <div className="pay-list">
            {payments.map((p) => (
              <div className="row" key={p.id}>
                <span
                  className={`pill ${p.tag === 'Advance' ? 't-hold' : 't-confirmed'}`}
                  style={{ fontSize: 11 }}
                >
                  {p.tag}
                </span>
                <span className="small">{p.text}</span>
                <b className="num" style={{ marginLeft: 'auto' }}>
                  {tk(p.amount)}
                </b>
                <button
                  type="button"
                  className="ibtn sm red"
                  title="Remove this payment"
                  aria-label="Remove this payment"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await onRemove(p.id);
                      if (!r.ok) return setError(r.error);
                      onDone('Payment removed');
                    })
                  }
                >
                  <Icon name="x" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        {hideForm ? (
          <div className="small muted">This month&apos;s salary is fully paid.</div>
        ) : (
          <>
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
          </>
        )}
      </div>
    </Modal>
  );
}

function EmployeeModal({
  e,
  accounts,
  onClose,
  onDone,
}: {
  e: PayrollEmployee | null;
  accounts: MoneyAccount[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [f, setF] = useState<EmployeeInput>({
    name: e?.name ?? '',
    role: e?.role ?? '',
    phone: e?.phone ?? '',
    salary: e?.salary ?? 0,
    joinedOn: e?.joinedOn ?? null,
    accountId: e?.accountId ?? accounts[0]?.id ?? null,
    isActive: e?.isActive ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal
      title={e ? 'Edit employee' : 'Add employee'}
      subtitle={e ? e.name : 'They will show in every month’s salary sheet'}
      onClose={onClose}
      footer={
        <>
          {e ? (
            <button
              type="button"
              className="btn red-t"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteEmployee(e.id);
                  if (!r.ok) return setError(r.error);
                  onDone('Employee deleted');
                })
              }
            >
              <Icon name="trash" />
              Delete
            </button>
          ) : null}
          <span style={{ flex: 1 }}></span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending}
            onClick={() => {
              if (!f.name.trim()) return setError('Type the name.');
              if (!f.salary) return setError('Type the monthly salary.');
              start(async () => {
                const r = await saveEmployee(e?.id ?? null, f);
                if (!r.ok) return setError(r.error);
                onDone(e ? 'Employee updated' : `${f.name} added`);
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
              placeholder="Full name"
              onChange={(x) => setF({ ...f, name: x.target.value })}
            />
          </label>
          <label className="fl">
            Job
            <input
              className="inp"
              maxLength={100}
              value={f.role ?? ''}
              placeholder="e.g. Order confirmation"
              onChange={(x) => setF({ ...f, role: x.target.value })}
            />
          </label>
        </div>
        <div className="grid2">
          <label className="fl">
            Phone
            <input
              className="inp"
              inputMode="numeric"
              maxLength={20}
              value={f.phone ?? ''}
              placeholder="01XXXXXXXXX"
              onChange={(x) => setF({ ...f, phone: x.target.value })}
            />
          </label>
          <label className="fl">
            Monthly salary ৳ *
            <input
              className="inp num"
              inputMode="numeric"
              value={f.salary || ''}
              placeholder="e.g. 10000"
              onChange={(x) => setF({ ...f, salary: num(x.target.value) })}
            />
          </label>
        </div>
        <div className="grid2">
          <label className="fl">
            Joined on
            <input
              className="inp"
              type="date"
              value={f.joinedOn ?? ''}
              onChange={(x) => setF({ ...f, joinedOn: x.target.value || null })}
            />
          </label>
          <label className="fl">
            Usually paid from
            <select
              className="inp"
              value={f.accountId ?? ''}
              onChange={(x) => setF({ ...f, accountId: x.target.value || null })}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {e ? (
          <label className="tg">
            <input
              type="checkbox"
              checked={f.isActive}
              onChange={(x) => setF({ ...f, isActive: x.target.checked })}
            />
            <span></span>Still working here
          </label>
        ) : null}
      </div>
    </Modal>
  );
}

function BillModal({
  b,
  onClose,
  onDone,
}: {
  b: PayrollBill | null;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [f, setF] = useState<BillInput>({
    name: b?.name ?? '',
    kind: b?.kind ?? 'utility',
    amount: b?.amount ?? 0,
    dueDay: b?.dueDay ?? 1,
    isActive: b?.isActive ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Modal
      title={b ? 'Edit bill' : 'Add bill'}
      subtitle="A cost you pay every month"
      onClose={onClose}
      footer={
        <>
          {b ? (
            <button
              type="button"
              className="btn red-t"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteBill(b.id);
                  if (!r.ok) return setError(r.error);
                  onDone('Bill deleted');
                })
              }
            >
              <Icon name="trash" />
              Delete
            </button>
          ) : null}
          <span style={{ flex: 1 }}></span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending}
            onClick={() => {
              if (!f.name.trim()) return setError('Type the bill name.');
              if (!f.amount) return setError('Type the monthly amount.');
              if (!f.dueDay) return setError('Pick the day the bill is due.');
              start(async () => {
                const r = await saveBill(b?.id ?? null, f);
                if (!r.ok) return setError(r.error);
                onDone(b ? 'Bill updated' : `${f.name} added`);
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
        <label className="fl">
          Bill name *
          <input
            className="inp"
            maxLength={100}
            value={f.name}
            placeholder="e.g. Electricity bill, Water, Store room rent"
            onChange={(x) => setF({ ...f, name: x.target.value })}
          />
        </label>
        <div className="grid2">
          <label className="fl">
            Type
            <select
              className="inp"
              value={f.kind}
              onChange={(x) => setF({ ...f, kind: x.target.value as BillKind })}
            >
              {(Object.keys(BILL_KINDS) as BillKind[]).map((k) => (
                <option key={k} value={k}>
                  {BILL_KINDS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="fl">
            Usual monthly amount ৳ *
            <input
              className="inp num"
              inputMode="numeric"
              value={f.amount || ''}
              onChange={(x) => setF({ ...f, amount: num(x.target.value) })}
            />
          </label>
        </div>
        <label className="fl" style={{ maxWidth: 200 }}>
          Due on day (1–28)
          <input
            className="inp num"
            inputMode="numeric"
            placeholder="e.g. 10"
            value={f.dueDay || ''}
            onChange={(x) => setF({ ...f, dueDay: Math.min(28, num(x.target.value)) })}
          />
        </label>
        {b ? (
          <label className="tg">
            <input
              type="checkbox"
              checked={f.isActive}
              onChange={(x) => setF({ ...f, isActive: x.target.checked })}
            />
            <span></span>Still paying this every month
          </label>
        ) : null}
      </div>
    </Modal>
  );
}
