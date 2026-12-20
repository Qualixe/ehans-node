'use server';

import type {
  AccountsPlan,
  AccountsYear,
  BillInput,
  BillPaymentInput,
  EmployeeInput,
  MoneyAccountInput,
  PayrollPaymentInput,
  SalaryAdjustmentInput,
  SalaryAdjustmentsInput,
  SalaryChangeInput,
  SupplierDetail,
  SupplierInput,
  SupplierPaymentInput,
  SupplierPurchaseInput,
  TransactionInput,
  TransactionsPage,
} from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
const run = async <T>(fn: () => Promise<T>, fallback: string): Promise<Result<T>> => {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    return { ok: false, error: [...new Set(errorMessages(error))].join(' ') || fallback };
  }
};
const send = (path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown) =>
  adminApi<void>(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }).then(
    () => null,
  );

// ---------------------------------------------------------------- suppliers

export async function saveSupplier(id: string | null, input: SupplierInput) {
  return run(
    () =>
      send(id ? `/accounts/suppliers/${id}` : '/accounts/suppliers', id ? 'PUT' : 'POST', input),
    'Could not save the supplier.',
  );
}

export async function deleteSupplier(id: string) {
  return run(() => send(`/accounts/suppliers/${id}`, 'DELETE'), 'Could not delete the supplier.');
}

export async function supplierDetail(id: string) {
  return run(
    () => adminApi<SupplierDetail>(`/accounts/suppliers/${id}`),
    'Could not open the supplier.',
  );
}

/** Supplier window Save: price book notes and the note about the supplier. */
export async function savePriceNotes(id: string, notes: Record<string, string>, note?: string) {
  return run(
    () => send(`/accounts/suppliers/${id}/price-notes`, 'PUT', { notes, note }),
    'Could not save the notes.',
  );
}

export async function savePurchase(input: SupplierPurchaseInput) {
  return run(() => send('/accounts/purchases', 'POST', input), 'Could not save the purchase.');
}

export async function deletePurchase(id: string) {
  return run(() => send(`/accounts/purchases/${id}`, 'DELETE'), 'Could not delete the purchase.');
}

export async function paySupplier(id: string, input: SupplierPaymentInput) {
  return run(
    () => send(`/accounts/suppliers/${id}/payments`, 'POST', input),
    'Could not save the payment.',
  );
}

export async function deleteSupplierPayment(id: string) {
  return run(
    () => send(`/accounts/supplier-payments/${id}`, 'DELETE'),
    'Could not remove the payment.',
  );
}

// ---------------------------------------------------------------- salary & bills

export async function saveEmployee(id: string | null, input: EmployeeInput) {
  return run(
    () =>
      send(id ? `/accounts/employees/${id}` : '/accounts/employees', id ? 'PUT' : 'POST', input),
    'Could not save the employee.',
  );
}

export async function deleteEmployee(id: string) {
  return run(() => send(`/accounts/employees/${id}`, 'DELETE'), 'Could not delete the employee.');
}

export async function paySalary(id: string, input: PayrollPaymentInput) {
  return run(
    () => send(`/accounts/employees/${id}/payments`, 'POST', input),
    'Could not save the payment.',
  );
}

export async function deleteSalaryPayment(id: string) {
  return run(
    () => send(`/accounts/salary-payments/${id}`, 'DELETE'),
    'Could not remove the payment.',
  );
}

export async function saveBill(id: string | null, input: BillInput) {
  return run(
    () => send(id ? `/accounts/bills/${id}` : '/accounts/bills', id ? 'PUT' : 'POST', input),
    'Could not save the bill.',
  );
}

export async function deleteBill(id: string) {
  return run(() => send(`/accounts/bills/${id}`, 'DELETE'), 'Could not delete the bill.');
}

export async function payBill(id: string, input: BillPaymentInput) {
  return run(
    () => send(`/accounts/bills/${id}/payments`, 'POST', input),
    'Could not save the payment.',
  );
}

export async function deleteBillPayment(id: string) {
  return run(
    () => send(`/accounts/bill-payments/${id}`, 'DELETE'),
    'Could not remove the payment.',
  );
}

// ---------------------------------------------------------------- budgets & owner salary

export async function saveAccountsPlan(input: AccountsPlan) {
  return run(() => send('/accounts/plan', 'PUT', input), 'Could not save.');
}

// ---------------------------------------------------------------- opening balances

/** Cash book → Opening balances (demo openAcOpenBal): rename accounts and set what each began with. */
export async function saveOpeningBalances(list: { id: string; input: MoneyAccountInput }[]) {
  return run(async () => {
    for (const a of list) await send(`/accounts/money/${a.id}`, 'PUT', a.input);
    return null;
  }, 'Could not save the opening balances.');
}

// ---------------------------------------------------------------- Accounts design additions

/** Receipt or profile photo; stored now, used once the form is saved. */
export async function uploadAccountsPhoto(form: FormData): Promise<Result<string>> {
  const file = form.get('image');
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose an image.' };
  return run(async () => {
    const body = new FormData();
    body.set('image', file, file.name);
    const res = await adminApi<{ path: string }>('/accounts/photos', { method: 'POST', body });
    return res.path;
  }, 'Could not upload the photo.');
}

export async function updateEntry(id: string, input: TransactionInput) {
  return run(() => send(`/accounts/transactions/${id}`, 'PUT', input), 'Could not save.');
}

/** Unlock a past month, or lock it again. */
export async function setMonthLock(month: string, locked: boolean) {
  return run(() => send('/accounts/lock', 'PUT', { month, locked }), 'Could not change the lock.');
}

export async function saveExpenseCategories(custom: string[], hidden: string[]) {
  return run(
    () => send('/accounts/categories', 'PUT', { custom, hidden }),
    'Could not save the categories.',
  );
}

export async function addMoneyAccount(input: MoneyAccountInput) {
  return run(() => send('/accounts/money', 'POST', input), 'Could not add the account.');
}

export async function removeMoneyAccount(id: string) {
  return run(() => send(`/accounts/money/${id}`, 'DELETE'), 'Could not delete the account.');
}

export async function reorderEmployees(ids: string[]) {
  return run(() => send('/accounts/employees-order', 'PUT', { ids }), 'Could not move.');
}

export async function addSalaryChange(id: string, input: SalaryChangeInput) {
  return run(
    () => send(`/accounts/employees/${id}/salary-changes`, 'POST', input),
    'Could not save the new salary.',
  );
}

export async function deleteSalaryChange(id: string) {
  return run(() => send(`/accounts/salary-changes/${id}`, 'DELETE'), 'Could not remove.');
}

export async function addSalaryAdjustment(id: string, input: SalaryAdjustmentInput) {
  return run(() => send(`/accounts/employees/${id}/adjustments`, 'POST', input), 'Could not save.');
}

export async function setSalaryAdjustments(id: string, input: SalaryAdjustmentsInput) {
  return run(() => send(`/accounts/employees/${id}/adjustments`, 'PUT', input), 'Could not save.');
}

export async function deleteSalaryAdjustment(id: string) {
  return run(() => send(`/accounts/salary-adjustments/${id}`, 'DELETE'), 'Could not remove.');
}

export async function loadYear(year: number) {
  return run(
    () => adminApi<AccountsYear>(`/accounts/year?year=${year}`),
    'Could not load the year report.',
  );
}

/** What the owner took in a month (Owner withdrawal pop-up: salary / taken / left). */
export async function loadOwnerTaken(month: string) {
  return run(async () => {
    if (!/^\d{4}-\d{2}$/.test(month)) return 0;
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
    const q = new URLSearchParams({
      type: 'expense',
      category: 'withdrawal',
      from: `${month}-01`,
      to: `${month}-${String(last.getUTCDate()).padStart(2, '0')}`,
    });
    const page = await adminApi<TransactionsPage>(`/accounts/transactions?${q}`);
    return page.totals.expense;
  }, 'Could not load your withdrawals.');
}
