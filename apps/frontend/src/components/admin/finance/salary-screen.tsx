'use client';

import {
  type AccountsPlan,
  BILL_KINDS,
  type BillInput,
  type BillKind,
  type EmployeeInput,
  type MoneyAccount,
  type PayrollBill,
  type PayrollEmployee,
  type PayrollMonth,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useRef, useState, useTransition } from 'react';
import {
  deleteBill,
  deleteBillPayment,
  deleteEmployee,
  deleteSalaryPayment,
  payBill,
  paySalary,
  saveBill,
  saveAccountsPlan,
  saveEmployee,
} from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '../demo-icon';
import { Avatar, fmtPhone, Modal, tk, ToastProvider, useToast } from '../panel/panel-ui';
import { MonthNav } from './ac-bits';
import { printArea } from './ac-print';
import { EntryButton } from './entry-modal';
import { OwnerButton } from './overview-plan';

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
  plan: AccountsPlan;
  ownerTaken: number;
  storeName: string;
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
  | { kind: 'payAll' }
  | { kind: 'sheet' }
  | { kind: 'slip'; e: PayrollEmployee }
  | null;

/** Accounts → Salary (client's Accounts demo acSalary). */
function Screen({
  data,
  accounts,
  today,
  manage,
  plan,
  ownerTaken,
  storeName,
}: {
  data: PayrollMonth;
  accounts: MoneyAccount[];
  today: string;
  manage: boolean;
  plan: AccountsPlan;
  ownerTaken: number;
  storeName: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const m = data.month;
  const E = data.employees;
  const active = accounts.filter((a) => a.isActive);
  const salTot = E.reduce((n, r) => n + r.salary, 0);
  const advTot = E.reduce((n, r) => n + r.advances, 0);
  const salPaid = E.reduce((n, r) => n + r.paid, 0);
  const salLeft = E.reduce((n, r) => n + r.left, 0);
  const pct = salTot ? Math.min(100, Math.round(((advTot + salPaid) / salTot) * 100)) : 0;
  const fullyPaid = E.filter((r) => r.left <= 0 && r.salary).length;
  const done = (msg: string) => {
    setDialog(null);
    toast(msg);
    router.refresh();
  };
  const go = (to: string) => `/admin/accounts/salary${to === data.current ? '' : `?month=${to}`}`;
  const right = { textAlign: 'right' } as const;
  const ownerLeft = plan.ownerSalary - ownerTaken;
  const dash = <span className="sh-d">–</span>;

  return (
    <div className="ac-page">
      <div className="ac-top">
        <MonthNav month={m} max={mShift(data.current, 1)} current={data.current} href={go} />
        <div className="row" style={{ gap: 8 }}>
          {manage && salLeft ? (
            <button type="button" className="btn" onClick={() => setDialog({ kind: 'payAll' })}>
              <Icon name="check" />
              Pay everyone · {tk(salLeft)}
            </button>
          ) : null}
          <button type="button" className="btn" onClick={() => setDialog({ kind: 'sheet' })}>
            <Icon name="print" />
            Salary sheet
          </button>
          {manage ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => setDialog({ kind: 'employee', e: null })}
            >
              <Icon name="plus" />
              Add employee
            </button>
          ) : null}
        </div>
      </div>

      <div className="card sal-sum">
        <div>
          <small>Salary this month</small>
          <b className="num">{tk(salTot)}</b>
          <span>
            {E.length} {E.length === 1 ? 'employee' : 'employees'}
          </span>
        </div>
        <div>
          <small>Advance given</small>
          <b className="num">{tk(advTot)}</b>
          <span>Cut from this month</span>
        </div>
        <div>
          <small>Salary paid</small>
          <b className="num" style={{ color: 'var(--ok)' }}>
            {tk(salPaid)}
          </b>
          <span>
            {fullyPaid} of {E.length} fully paid
          </span>
        </div>
        <div className="fr">
          <small>Still to pay</small>
          <b className="num">{tk(salLeft)}</b>
          <span className="sal-bar">
            <i style={{ width: `${pct}%` }}></i>
          </span>
          <span>{pct}% of the month&apos;s salary is out</span>
        </div>
      </div>

      <div className="card sal-own">
        <span className="so-av">
          <svg className="so-crown" viewBox="0 0 24 16" aria-label="Owner" role="img">
            <title>Owner</title>
            <path d="M2 5.2l4.6 3.6L12 1.5l5.4 7.3L22 5.2l-2 9.3H4z" fill="#F6D776" />
            <circle cx="2" cy="5" r="1.7" fill="#F6D776" />
            <circle cx="12" cy="1.6" r="1.7" fill="#F6D776" />
            <circle cx="22" cy="5" r="1.7" fill="#F6D776" />
          </svg>
          <Avatar name={plan.ownerName || 'Owner'} size={40} />
        </span>
        <span className="so-t">
          <b>{plan.ownerName || 'Owner'}</b>
          <small>
            Monthly salary {plan.ownerSalary ? tk(plan.ownerSalary) : 'not set'} · taken through
            Owner withdrawal
          </small>
        </span>
        <span className="so-n">
          <small>Taken</small>
          <b className="num">{tk(ownerTaken)}</b>
        </span>
        <span className="so-n">
          <small>{ownerLeft < 0 ? 'Over by' : 'Left'}</small>
          <b className="num" style={{ color: ownerLeft < 0 ? 'var(--bad)' : 'var(--ok)' }}>
            {tk(Math.abs(ownerLeft))}
          </b>
        </span>
        {manage ? (
          <div className="row" style={{ gap: 6 }}>
            <OwnerButton plan={plan} className="btn sm">
              <Icon name="edit" />
              Edit
            </OwnerButton>
            {m === data.current ? (
              <EntryButton
                kind="expense"
                category="withdrawal"
                title="Owner withdrawal"
                accounts={accounts}
                today={today}
                className="btn sm dark-b"
              >
                <Icon name="wallet" />
                Withdraw
              </EntryButton>
            ) : null}
          </div>
        ) : (
          <span></span>
        )}
      </div>

      <div className="card dc" style={{ padding: 0 }}>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Employee</th>
                <th style={right}>Salary</th>
                <th style={right}>Advance</th>
                <th style={right}>Paid</th>
                <th style={right}>To pay</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {E.map((r) => {
                const any = r.advances + r.paid;
                return (
                  <tr key={r.id} className="emp-r">
                    <td>
                      <div className="row" style={{ gap: 10 }}>
                        <Avatar name={r.name} size={36} />
                        <div style={{ minWidth: 0 }}>
                          <button
                            type="button"
                            className="linkname"
                            disabled={!manage}
                            onClick={() => setDialog({ kind: 'employee', e: r })}
                          >
                            {r.name}
                          </button>
                          {r.role || !r.isActive ? (
                            <div className="small muted">
                              {r.role ?? ''}
                              {r.isActive ? null : (
                                <span style={{ color: 'var(--bad)' }}>
                                  {r.role ? ' · ' : ''}Left
                                </span>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="num" style={right}>
                      <b>{tk(r.salary)}</b>
                    </td>
                    <td className="num" style={right}>
                      {r.advances ? tk(r.advances) : dash}
                    </td>
                    <td className="num" style={right}>
                      {r.paid ? tk(r.paid) : dash}
                    </td>
                    <td className="num" style={right}>
                      <b>{tk(r.left)}</b>
                      {r.left <= 0 && r.salary ? (
                        <div className="small" style={{ color: 'var(--ok)', fontWeight: 700 }}>
                          Paid ✓
                        </div>
                      ) : any ? (
                        <div className="small" style={{ color: 'var(--warn)', fontWeight: 600 }}>
                          Partly paid
                        </div>
                      ) : null}
                      {r.over ? (
                        <div className="small" style={{ color: 'var(--bad)' }}>
                          {tk(r.over)} extra paid
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <div className="acts" style={{ justifyContent: 'flex-end' }}>
                        {manage ? (
                          <>
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => setDialog({ kind: 'pay', e: r, pay: 'advance' })}
                            >
                              Advance
                            </button>
                            {r.left ? (
                              <button
                                type="button"
                                className="btn sm dark-b"
                                onClick={() => setDialog({ kind: 'pay', e: r, pay: 'salary' })}
                              >
                                Pay {tk(r.left)}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => setDialog({ kind: 'pay', e: r, pay: 'salary' })}
                              >
                                Details
                              </button>
                            )}
                          </>
                        ) : null}
                        <button
                          type="button"
                          className="ibtn sm"
                          aria-label="Payslip"
                          title="Payslip"
                          onClick={() => setDialog({ kind: 'slip', e: r })}
                        >
                          <Icon name="print" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {E.length ? (
                <tr className="tot">
                  <td>
                    Total · {E.length} {E.length === 1 ? 'employee' : 'employees'}
                  </td>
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
                  <td></td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty" style={{ padding: '34px 12px', textAlign: 'center' }}>
                      <b style={{ display: 'block', color: 'var(--ink)', marginBottom: 4 }}>
                        No employees yet
                      </b>
                      <span className="small muted">
                        Click <b>Add employee</b> at the top to add your team with their salary.
                        Then pay or give advance from here every month.
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Set each person&apos;s salary once. Advance is cut from the same month. Every payment is
        added to Expenses automatically. Click a name to edit, or the print icon for a payslip. Rent
        and bills are in Expenses → Monthly bills.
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
          title={`${dialog.pay === 'advance' ? 'Advance' : 'Pay salary'} · ${dialog.e.name}`}
          subtitle={`${mLabel(m)} · monthly salary ${tk(dialog.e.salary)}`}
          summary={[
            ['Salary', dialog.e.salary],
            ['− Advance', dialog.e.advances],
            ['− Paid', dialog.e.paid],
            ['To pay', dialog.e.left],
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
      {dialog?.kind === 'payAll' ? (
        <PayAllModal
          month={m}
          employees={E.filter((r) => r.left > 0)}
          accounts={active}
          today={today}
          onClose={() => setDialog(null)}
          onDone={(msg) => done(msg)}
        />
      ) : null}
      {dialog?.kind === 'sheet' ? (
        <SheetModal data={data} storeName={storeName} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === 'slip' ? (
        <SlipModal e={dialog.e} month={m} storeName={storeName} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}

function StoreMark() {
  return (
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
          E
        </text>
      </svg>
    </div>
  );
}

/** "Pay everyone" (demo openAcPayAll): pay what's left to each picked person in one go. */
function PayAllModal({
  month,
  employees,
  accounts,
  today,
  onClose,
  onDone,
}: {
  month: string;
  employees: PayrollEmployee[];
  accounts: MoneyAccount[];
  today: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [picked, setPicked] = useState<string[]>(employees.map((e) => e.id));
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.kind === 'bank')?.id ?? accounts[0]?.id ?? '',
  );
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const chosen = employees.filter((e) => picked.includes(e.id));
  const total = chosen.reduce((n, e) => n + e.left, 0);
  const pay = () =>
    start(async () => {
      if (!chosen.length) return setError('Pick at least one person.');
      let n = 0;
      for (const e of chosen) {
        const r = await paySalary(e.id, {
          month,
          kind: 'salary',
          amount: e.left,
          date,
          accountId,
          note: null,
        });
        if (!r.ok) return setError(`${e.name}: ${r.error}${n ? ` (${n} paid before this)` : ''}`);
        n++;
      }
      onDone(`Salary paid to ${n} ${n === 1 ? 'person' : 'people'} · ${tk(total)}`);
    });
  return (
    <Modal
      title="Pay everyone"
      subtitle={`${mLabel(month)} · ${employees.length} ${employees.length === 1 ? 'person' : 'people'}`}
      size="mid"
      onClose={onClose}
      footer={
        <>
          <span className="small muted" style={{ marginRight: 'auto' }}>
            Total <b className="num">{tk(total)}</b>
          </span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={pay}>
            Pay selected
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="pa-list">
          {employees.map((e) => (
            <label className="pa-r" key={e.id}>
              <input
                type="checkbox"
                checked={picked.includes(e.id)}
                onChange={(ev) =>
                  setPicked((p) => (ev.target.checked ? [...p, e.id] : p.filter((x) => x !== e.id)))
                }
              />
              <Avatar name={e.name} size={28} />
              <span>{e.name}</span>
              <b className="num">{tk(e.left)}</b>
            </label>
          ))}
        </div>
        <div className="row" style={{ gap: 12 }}>
          <label className="fl" style={{ flex: 1 }}>
            Pay from
            <select
              className="inp"
              value={accountId}
              onChange={(ev) => setAccountId(ev.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="fl" style={{ flex: 1 }}>
            Date
            <input
              className="inp"
              type="date"
              value={date}
              onChange={(ev) => setDate(ev.target.value)}
            />
          </label>
        </div>
        <ErrorBox error={error} />
      </div>
    </Modal>
  );
}

/** "Salary sheet" (demo openAcSalSheet): the month's salary, advances and payments, to print. */
function SheetModal({
  data,
  storeName,
  onClose,
}: {
  data: PayrollMonth;
  storeName: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const E = data.employees;
  const T = (k: 'salary' | 'advances' | 'paid' | 'left') => E.reduce((n, e) => n + e[k], 0);
  const sh = <span className="sh-d">–</span>;
  return (
    <Modal
      title="Salary sheet"
      subtitle={`${mLabel(data.month)} · ${E.length} employees`}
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
            onClick={() => printArea(ref.current, true)}
          >
            <Icon name="print" />
            Print / PDF
          </button>
        </>
      }
    >
      <div className="rk-paper" ref={ref}>
        <div className="ssh">
          <div className="slp-h">
            <StoreMark />
            <div>
              <b>{storeName}</b>
              <small>Salary sheet · {mLabel(data.month)}</small>
            </div>
            <span className={`slp-st ${T('left') <= 0 ? 'ok' : ''}`}>
              {T('left') <= 0 ? 'ALL PAID' : `DUE ${tk(T('left'))}`}
            </span>
          </div>
          <table className="ssh-t">
            <thead>
              <tr>
                <th>#</th>
                <th>Employee</th>
                <th className="r">Salary</th>
                <th className="r">Advance</th>
                <th className="r">Salary paid</th>
                <th className="r">Total received</th>
                <th>Paid on</th>
              </tr>
            </thead>
            <tbody>
              {E.map((e, i) => {
                const adv = e.payments.filter((p) => p.kind === 'advance');
                const sal = e.payments.filter((p) => p.kind === 'salary');
                return (
                  <tr key={e.id}>
                    <td>{i + 1}</td>
                    <td>
                      <b>{e.name}</b>
                      <small>{e.role ?? ''}</small>
                    </td>
                    <td className="r">{tk(e.salary)}</td>
                    <td className="r">
                      {adv.length
                        ? adv.map((p) => (
                            <div key={p.id}>
                              {tk(p.amount)}
                              {p.note ? <small className="why">{p.note}</small> : null}
                            </div>
                          ))
                        : sh}
                    </td>
                    <td className="r">{e.paid ? tk(e.paid) : sh}</td>
                    <td className="r">
                      <b>{tk(e.advances + e.paid)}</b>
                      {e.left > 0 ? <small className="due">Due {tk(e.left)}</small> : null}
                    </td>
                    <td className="pd">
                      {sal.length
                        ? sal.map((p) => (
                            <div key={p.id}>
                              {dd(p.date)} · {p.account}
                            </div>
                          ))
                        : sh}
                    </td>
                  </tr>
                );
              })}
              <tr className="tot">
                <td></td>
                <td>Total</td>
                <td className="r">{tk(T('salary'))}</td>
                <td className="r">{tk(T('advances'))}</td>
                <td className="r">{tk(T('paid'))}</td>
                <td className="r">{tk(T('advances') + T('paid'))}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
          <div className="ssh-sum">
            <div>
              <small>Salary for the month</small>
              <b>{tk(T('salary'))}</b>
            </div>
            <div>
              <small>Given as advance</small>
              <b>{tk(T('advances'))}</b>
            </div>
            <div>
              <small>Paid as salary</small>
              <b>{tk(T('paid'))}</b>
            </div>
            <div>
              <small>Still due</small>
              <b>{tk(Math.max(0, T('left')))}</b>
            </div>
          </div>
          <div className="slp-sig">
            <span>Checked by</span>
            <span>Approved by</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** Payslip (demo openAcSlip). */
function SlipModal({
  e,
  month,
  storeName,
  onClose,
}: {
  e: PayrollEmployee;
  month: string;
  storeName: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const adv = e.payments.filter((p) => p.kind === 'advance');
  const sal = e.payments.filter((p) => p.kind === 'salary');
  const paidAll = e.left <= 0 && e.salary > 0;
  return (
    <Modal
      title={`Payslip · ${e.name}`}
      subtitle={mLabel(month)}
      size="mid"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn primary" onClick={() => printArea(ref.current)}>
            <Icon name="print" />
            Print / PDF
          </button>
        </>
      }
    >
      <div className="rk-paper" ref={ref}>
        <div className="slp">
          <div className="slp-h">
            <StoreMark />
            <div>
              <b>{storeName}</b>
              <small>Payslip · {mLabel(month)}</small>
            </div>
            <span className={`slp-st ${paidAll ? 'ok' : ''}`}>
              {paidAll ? 'PAID' : `DUE ${tk(e.left)}`}
            </span>
          </div>
          <div className="slp-who">
            <div>
              <small>Employee</small>
              <b>{e.name}</b>
            </div>
            <div>
              <small>Role</small>
              <b>{e.role || '—'}</b>
            </div>
            <div>
              <small>Phone</small>
              <b>{e.phone ? fmtPhone(e.phone) : '—'}</b>
            </div>
            <div>
              <small>Joined</small>
              <b>{e.joinedOn ? dd(e.joinedOn) : '—'}</b>
            </div>
          </div>
          <div className="slp-cols">
            <div>
              <h4>Earnings</h4>
              <div className="slp-r">
                <span>Basic salary</span>
                <b className="num">{tk(e.salary)}</b>
              </div>
              <div className="slp-r t">
                <span>Total earnings</span>
                <b className="num">{tk(e.salary)}</b>
              </div>
            </div>
            <div>
              <h4>Deductions</h4>
              {adv.length ? (
                adv.map((p) => (
                  <div className="slp-r" key={p.id}>
                    <span>Advance · {dd(p.date)}</span>
                    <b className="num">{tk(p.amount)}</b>
                  </div>
                ))
              ) : (
                <div className="slp-r">
                  <span className="muted">None</span>
                  <b></b>
                </div>
              )}
              <div className="slp-r t">
                <span>Total deductions</span>
                <b className="num">{tk(e.advances)}</b>
              </div>
            </div>
          </div>
          <div className="slp-net">
            <span>Net salary</span>
            <b className="num">{tk(Math.max(0, e.salary - e.advances))}</b>
          </div>
          <div className="slp-paid">
            {sal.length
              ? sal.map((p) => (
                  <div key={p.id}>
                    Paid {tk(p.amount)} on {dd(p.date)} from {p.account}
                  </div>
                ))
              : 'Not paid yet'}
          </div>
          <div className="slp-sig">
            <span>Employee signature</span>
            <span>Approved by</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/**
 * "Monthly bills" (demo openAcBills, on Expenses): rent and bills that come every month, each
 * with a Pay button; payments are recorded as expenses. Also the staff salary day.
 */
export function BillsButton(props: {
  data: PayrollMonth;
  accounts: MoneyAccount[];
  today: string;
  plan: AccountsPlan;
  className: string;
  children: ReactNode;
  startOpen?: boolean;
}) {
  return (
    <ToastProvider>
      <Bills {...props} />
    </ToastProvider>
  );
}

function Bills({
  data,
  accounts,
  today,
  plan,
  className,
  children,
  startOpen = false,
}: {
  data: PayrollMonth;
  accounts: MoneyAccount[];
  today: string;
  plan: AccountsPlan;
  className: string;
  children: ReactNode;
  startOpen?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<
    null | 'list' | { kind: 'bill'; b: PayrollBill | null } | { kind: 'billPay'; b: PayrollBill }
  >(startOpen ? 'list' : null);
  const [salaryDay, setSalaryDay] = useState(String(plan.salaryDay));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const active = accounts.filter((a) => a.isActive);
  const m = data.month;
  const B = data.bills;
  const back = (msg: string) => {
    toast(msg);
    setView('list');
    router.refresh();
  };
  const saveDay = () =>
    start(async () => {
      const day = Math.min(28, Math.max(1, Number(salaryDay.replace(/\D/g, '')) || 1));
      const r = await saveAccountsPlan({ ...plan, salaryDay: day });
      if (!r.ok) return setError(r.error);
      toast('Salary day saved');
      router.refresh();
    });
  return (
    <>
      <button type="button" className={className} onClick={() => setView('list')}>
        {children}
      </button>
      {view === 'list' ? (
        <Modal
          title="Monthly bills"
          subtitle={`Bills that come every month · ${mLabel(m)}. Each shows on the Overview with a Pay button.`}
          size="mid"
          onClose={() => setView(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setView(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => setView({ kind: 'bill', b: null })}
              >
                <Icon name="plus" />
                Add bill
              </button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
              <label className="fl" style={{ maxWidth: 260 }}>
                Salary day <small className="muted">(day of month you pay staff)</small>
                <input
                  className="inp"
                  inputMode="numeric"
                  value={salaryDay}
                  onChange={(e) => setSalaryDay(e.target.value)}
                  placeholder="e.g. 5"
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={pending || salaryDay === String(plan.salaryDay)}
                onClick={saveDay}
              >
                Save
              </button>
            </div>
            <div className="bl-list">
              {B.length ? (
                B.map((b) => (
                  <div className={`bl-r ${b.paid ? 'paid' : ''}`} key={b.id}>
                    <span className="bl-d">
                      <b>{b.dueDay}</b>
                      <small>{mLabel(m).slice(0, 3)}</small>
                    </span>
                    <span className="bl-t">
                      <button
                        type="button"
                        className="linkname"
                        onClick={() => setView({ kind: 'bill', b })}
                      >
                        {b.name}
                      </button>
                      <small>
                        {BILL_KINDS[b.kind]}
                        {b.isActive ? '' : ' · stopped'}
                        {b.payments.length
                          ? ` · paid ${b.payments.map((p) => `${dd(p.date)} (${p.account})`).join(', ')}`
                          : ` · usually ${tk(b.amount)}`}
                      </small>
                    </span>
                    <b className="num">{tk(b.paid || b.amount)}</b>
                    <button
                      type="button"
                      className={`btn sm ${b.paid ? '' : 'dark-b'}`}
                      onClick={() => setView({ kind: 'billPay', b })}
                    >
                      {b.paid ? 'Details' : 'Pay'}
                    </button>
                  </div>
                ))
              ) : (
                <div className="empty">No monthly bills yet. Add office rent, electricity…</div>
              )}
            </div>
            <ErrorBox error={error} />
          </div>
        </Modal>
      ) : null}
      {view && view !== 'list' && view.kind === 'bill' ? (
        <BillModal b={view.b} onClose={() => setView('list')} onDone={back} />
      ) : null}
      {view && view !== 'list' && view.kind === 'billPay' ? (
        <PayModal
          title={`Pay ${view.b.name}`}
          subtitle={mLabel(m)}
          summary={null}
          payments={view.b.payments.map((p) => ({
            id: p.id,
            tag: 'Paid',
            text: `${dd(p.date)} · ${p.account}${p.note ? ` · ${p.note}` : ''}`,
            amount: p.amount,
          }))}
          defaultAmount={view.b.paid ? 0 : view.b.amount}
          defaultAccount={null}
          accounts={active}
          today={today}
          button={view.b.paid ? 'Add another payment' : 'Mark as paid'}
          hideForm={false}
          onRemove={deleteBillPayment}
          onPay={(input) => payBill(view.b.id, { ...input, month: m })}
          onClose={() => setView('list')}
          onDone={back}
        />
      ) : null}
    </>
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
