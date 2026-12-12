'use client';

import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  MONEY_ACCOUNT_KIND_LABELS,
  MONEY_ACCOUNT_KINDS,
  type MoneyAccount,
  type TransactionType,
} from '@ehans/shared';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { AccountsFormState } from '@/app/admin/(panel)/accounts/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

type Action = (prev: AccountsFormState, form: FormData) => Promise<AccountsFormState>;

/** Accounts → add / edit a money account (cash, bKash/Nagad, bank). */
export function MoneyAccountForm({
  account,
  action,
}: {
  account: MoneyAccount | null;
  action: Action;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="admin-card max-w-2xl space-y-4 p-6"
      >
        <fieldset disabled={pending} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="admin-label">
                Name *
              </label>
              <input
                id="name"
                name="name"
                defaultValue={account?.name}
                required
                maxLength={60}
                className="admin-input"
                placeholder="bKash merchant"
              />
            </div>
            <div>
              <label htmlFor="kind" className="admin-label">
                Type
              </label>
              <select
                id="kind"
                name="kind"
                defaultValue={account?.kind ?? 'cash'}
                className="admin-input"
              >
                {MONEY_ACCOUNT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {MONEY_ACCOUNT_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="openingBalance" className="admin-label">
                Opening balance (৳)
              </label>
              <input
                id="openingBalance"
                name="openingBalance"
                type="number"
                step={1}
                defaultValue={account?.openingBalance ?? 0}
                className="admin-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                What was in it before you started recording here.
              </p>
            </div>
            <div>
              <label htmlFor="note" className="admin-label">
                Note
              </label>
              <input
                id="note"
                name="note"
                defaultValue={account?.note ?? ''}
                maxLength={200}
                className="admin-input"
                placeholder="Number or account no."
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              name="isActive"
              value="1"
              defaultChecked={account?.isActive ?? true}
              className="size-4 accent-blue-600"
            />
            In use (switched-off accounts keep their history but leave the forms)
          </label>
          <div className="flex gap-3">
            <button type="submit" className="admin-btn-primary" aria-busy={pending}>
              {pending ? 'Saving…' : account ? 'Save account' : 'Add account'}
            </button>
            <Link href="/admin/accounts/cash-book" className="admin-btn-secondary">
              Cancel
            </Link>
          </div>
        </fieldset>
      </form>
    </>
  );
}

const TYPES: [TransactionType, string][] = [
  ['expense', 'Expense'],
  ['income', 'Income'],
  ['transfer', 'Transfer'],
];

/** Accounts → record income, an expense or a transfer between accounts. */
export function TransactionForm({
  accounts,
  initialType,
  initialCategory,
  today,
  action,
}: {
  accounts: MoneyAccount[];
  initialType: TransactionType;
  initialCategory: string | null;
  today: string;
  action: Action;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [type, setType] = useState<TransactionType>(initialType);
  const active = accounts.filter((a) => a.isActive);
  const categories = Object.entries(type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES);

  if (!active.length) {
    return (
      <div className="admin-card max-w-2xl p-8 text-center text-sm text-slate-400">
        Add a money account first (cash, bKash, bank).{' '}
        <Link href="/admin/accounts/money/new" className="admin-link">
          Add account
        </Link>
      </div>
    );
  }

  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="admin-card max-w-2xl space-y-4 p-6"
      >
        <fieldset disabled={pending} className="space-y-4">
          <input type="hidden" name="type" value={type} />
          <div className="inline-flex rounded-lg bg-ink-800 p-0.5 text-sm" role="tablist">
            {TYPES.map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={type === t}
                onClick={() => setType(t)}
                className={`rounded-md px-4 py-1.5 font-semibold ${type === t ? 'bg-white text-fg shadow dark:bg-ink-600' : 'text-slate-400'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="amount" className="admin-label">
                Amount (৳) *
              </label>
              <input
                id="amount"
                name="amount"
                type="number"
                min={1}
                step={1}
                required
                className="admin-input text-lg font-semibold"
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="date" className="admin-label">
                Date *
              </label>
              <input
                id="date"
                name="date"
                type="date"
                required
                max={today}
                defaultValue={today}
                className="admin-input"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="accountId" className="admin-label">
                {type === 'income' ? 'Into account *' : 'From account *'}
              </label>
              <select id="accountId" name="accountId" required className="admin-input">
                {active.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} (৳{a.balance.toLocaleString('en-US')})
                  </option>
                ))}
              </select>
            </div>
            {type === 'transfer' ? (
              <div>
                <label htmlFor="toAccountId" className="admin-label">
                  To account *
                </label>
                <select
                  id="toAccountId"
                  name="toAccountId"
                  required
                  defaultValue={active[1]?.id ?? ''}
                  className="admin-input"
                >
                  <option value="">Choose…</option>
                  {active.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="category" className="admin-label">
                  Category *
                </label>
                <select
                  key={type}
                  id="category"
                  name="category"
                  required
                  defaultValue={
                    initialCategory && categories.some(([k]) => k === initialCategory)
                      ? initialCategory
                      : ''
                  }
                  className="admin-input"
                >
                  <option value="">Choose…</option>
                  {categories.map(([k, c]) => (
                    <option key={k} value={k}>
                      {c.label}
                      {c.pl ? '' : ' (not in profit)'}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="note" className="admin-label">
              Note
            </label>
            <input
              id="note"
              name="note"
              maxLength={300}
              className="admin-input"
              placeholder={
                type === 'expense'
                  ? 'Facebook ads for Eid campaign'
                  : type === 'income'
                    ? 'Steadfast payout #1234'
                    : 'Cash deposited to bank'
              }
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="submit" className="admin-btn-primary" aria-busy={pending}>
              {pending ? 'Saving…' : 'Save'}
            </button>
            <button type="submit" name="again" value="1" className="admin-btn-secondary">
              Save and add another
            </button>
            <Link href="/admin/accounts/cash-book" className="admin-btn-secondary">
              Cancel
            </Link>
          </div>
        </fieldset>
      </form>
    </>
  );
}
