'use server';

import type {
  MoneyAccountInput,
  MoneyAccountKind,
  TransactionInput,
  TransactionType,
} from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface AccountsFormState {
  errors?: string[];
}

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
/** Whole taka; "1,250" is accepted. Blanks become NaN so the API answers with its message. */
const taka = (form: FormData, key: string) => {
  const v = text(form, key).replace(/[,\s৳]/g, '');
  return v === '' ? Number.NaN : Number(v);
};

/** Add (id null) or edit a money account. */
export async function saveMoneyAccount(
  id: string | null,
  _prev: AccountsFormState,
  form: FormData,
): Promise<AccountsFormState> {
  const body: MoneyAccountInput = {
    name: text(form, 'name'),
    kind: text(form, 'kind') as MoneyAccountKind,
    note: text(form, 'note') || null,
    openingBalance: text(form, 'openingBalance') === '' ? 0 : taka(form, 'openingBalance'),
    isActive: form.get('isActive') === '1',
  };
  try {
    await adminApi(id ? `/accounts/money/${id}` : '/accounts/money', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  await flash(id ? 'Account saved.' : `Account “${body.name}” added.`);
  redirect('/admin/accounts/cash-book');
}

export async function deleteMoneyAccount(id: string): Promise<void> {
  try {
    await adminApi(`/accounts/money/${id}`, { method: 'DELETE' });
    await flash('Account deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The account could not be deleted.', 'error');
  }
  redirect('/admin/accounts/cash-book');
}

const LABEL: Record<TransactionType, string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
};

/** Record income, an expense or a transfer. "Save and add another" stays on the form. */
export async function saveTransaction(
  _prev: AccountsFormState,
  form: FormData,
): Promise<AccountsFormState> {
  const type = text(form, 'type') as TransactionType;
  const body: TransactionInput = {
    type,
    date: text(form, 'date'),
    amount: taka(form, 'amount'),
    accountId: text(form, 'accountId'),
    toAccountId: type === 'transfer' ? text(form, 'toAccountId') || null : null,
    category: type === 'transfer' ? null : text(form, 'category') || null,
    note: text(form, 'note') || null,
  };
  try {
    await adminApi('/accounts/transactions', { method: 'POST', body: JSON.stringify(body) });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  await flash(`${LABEL[type]} of ৳${body.amount.toLocaleString('en-US')} recorded.`);
  if (form.get('again') === '1') redirect(`/admin/accounts/new?type=${type}`);
  redirect('/admin/accounts/transactions');
}

const back = (returnTo: string) =>
  returnTo.startsWith('/admin/accounts') ? returnTo : '/admin/accounts/transactions';

export async function deleteTransaction(id: string, returnTo: string): Promise<void> {
  try {
    await adminApi(`/accounts/transactions/${id}`, { method: 'DELETE' });
    await flash('Entry deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The entry could not be deleted.', 'error');
  }
  redirect(back(returnTo));
}

type Result = { ok: true } | { ok: false; error: string };

/** In-page "Add an entry" and "Move money between accounts" (demo ledger / accounts). */
export async function recordEntry(body: TransactionInput): Promise<Result> {
  try {
    await adminApi('/accounts/transactions', { method: 'POST', body: JSON.stringify(body) });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
}

export async function removeEntry(id: string): Promise<Result> {
  try {
    await adminApi(`/accounts/transactions/${id}`, { method: 'DELETE' });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
}
