'use client';

import { type AccountsPlan, EXPENSE_CATEGORIES, type ExpenseCategory } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import { saveAccountsPlan } from '@/app/admin/(panel)/accounts/hub-actions';
import { Icon } from '@/components/admin/demo-icon';
import { Avatar, Modal } from '@/components/admin/panel/panel-ui';
import { tk } from '@/components/admin/panel/fmt';
import { EXPENSE_META } from './expense-meta';

const CATS = Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[];
const digits = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

function useSave(onDone: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const save = (plan: AccountsPlan) =>
    start(async () => {
      const r = await saveAccountsPlan(plan);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      onDone();
      router.refresh();
    });
  return { pending, error, save };
}

/** "Set budgets" (demo openAcBudget): a monthly limit per expense category. */
export function BudgetButton({
  plan,
  spent,
  monthName,
  className,
  children,
}: {
  plan: AccountsPlan;
  spent: Partial<Record<string, number>>;
  monthName: string;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const { pending, error, save } = useSave(() => setOpen(false));
  const show = () => {
    setValues(
      Object.fromEntries(CATS.map((c) => [c, plan.budgets[c] ? String(plan.budgets[c]) : ''])),
    );
    setOpen(true);
  };
  const submit = () => {
    const budgets: AccountsPlan['budgets'] = {};
    for (const c of CATS) {
      const v = digits(values[c] ?? '');
      if (v) budgets[c] = v;
    }
    save({ ...plan, budgets });
  };
  return (
    <>
      <button type="button" className={className} onClick={show}>
        {children}
      </button>
      {open ? (
        <Modal
          size="mid"
          title="Monthly budgets"
          subtitle="Set a limit for any category. Leave it empty for no limit. The same limit repeats every month."
          onClose={() => setOpen(false)}
          footer={
            <>
              {error ? (
                <span className="small" style={{ color: 'var(--bad)', marginRight: 'auto' }}>
                  {error}
                </span>
              ) : null}
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn primary" disabled={pending} onClick={submit}>
                <Icon name="check" />
                Save budgets
              </button>
            </>
          }
        >
          <div className="bd-list">
            {CATS.map((c) => (
              <label className="bd-r" key={c}>
                <i>
                  <Icon name={EXPENSE_META[c][0]} />
                </i>
                <span>
                  <b>{EXPENSE_CATEGORIES[c].label}</b>
                  <small>
                    Spent {tk(spent[c] ?? 0)} in {monthName}
                  </small>
                </span>
                <span className="bd-in">
                  <em>৳</em>
                  <input
                    className="inp num"
                    inputMode="numeric"
                    placeholder="e.g. 5000"
                    value={values[c] ?? ''}
                    onChange={(e) => setValues({ ...values, [c]: e.target.value })}
                  />
                </span>
              </label>
            ))}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

/** "Owner profile & salary" (demo openAcOwnerSet). */
export function OwnerButton({
  plan,
  className,
  label,
  children,
}: {
  plan: AccountsPlan;
  className: string;
  label?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(plan.ownerName);
  const [salary, setSalary] = useState(plan.ownerSalary ? String(plan.ownerSalary) : '');
  const { pending, error, save } = useSave(() => setOpen(false));
  const submit = () => save({ ...plan, ownerName: name.trim(), ownerSalary: digits(salary) });
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        title={label}
        onClick={() => {
          setName(plan.ownerName);
          setSalary(plan.ownerSalary ? String(plan.ownerSalary) : '');
          setOpen(true);
        }}
      >
        {children}
      </button>
      {open ? (
        <Modal
          title="Owner profile & salary"
          subtitle="Your name and monthly salary. Owner withdrawals are taken from this amount."
          onClose={() => setOpen(false)}
          footer={
            <>
              {error ? (
                <span className="small" style={{ color: 'var(--bad)', marginRight: 'auto' }}>
                  {error}
                </span>
              ) : null}
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn primary" disabled={pending} onClick={submit}>
                <Icon name="check" />
                Save
              </button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="row" style={{ gap: 14, alignItems: 'center' }}>
              <Avatar name={name || 'Owner'} size={64} />
            </div>
            <div className="grid2">
              <label className="fl">
                Name
                <input
                  className="inp"
                  value={name}
                  maxLength={80}
                  placeholder="e.g. Sabbir Hossain"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="fl">
                Monthly salary ৳ *
                <input
                  className="inp num"
                  inputMode="numeric"
                  value={salary}
                  placeholder="e.g. 50000"
                  onChange={(e) => setSalary(e.target.value)}
                />
              </label>
            </div>
            <small className="muted">
              You&apos;ll see how much is left each month as you take owner withdrawals.
            </small>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
