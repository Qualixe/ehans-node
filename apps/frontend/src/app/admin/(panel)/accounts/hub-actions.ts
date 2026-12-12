'use server';

import type {
  AccountsPlan,
  BillInput,
  BillPaymentInput,
  EmployeeInput,
  MoneyAccountInput,
  PayrollPaymentInput,
  SupplierDetail,
  SupplierInput,
  SupplierPaymentInput,
  SupplierPurchaseInput,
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
