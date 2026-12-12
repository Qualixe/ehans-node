import {
  type CategoryAmount,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type MoneyAccount,
  type TransactionsPage,
  canManage,
} from '@ehans/shared';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { Ledger, type LedgerFilters } from '@/components/admin/finance/ledger';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

type Search = Record<string, string | string[] | undefined>;

/**
 * The ledger screen shared by Accounts → Income (`/admin/accounts/income`), Expenses
 * (`/admin/accounts/expenses`) and all entries (`/admin/accounts/transactions`).
 */
export async function LedgerView({ type, sp }: { type?: 'income' | 'expense'; sp: Search }) {
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const cats: Record<string, unknown> =
    type === 'income' ? INCOME_CATEGORIES : type === 'expense' ? EXPENSE_CATEGORIES : {};
  const filters: LedgerFilters = {
    type,
    category: str('category') in cats ? str('category') : undefined,
    page: Math.max(1, Number(str('page')) || 1),
  };
  const query = new URLSearchParams({ page: String(filters.page) });
  if (filters.type) query.set('type', filters.type);
  if (filters.category) query.set('category', filters.category);

  const [user, accounts, list, spending] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MoneyAccount[]>('/accounts/money'),
    adminApi<TransactionsPage>(`/accounts/transactions?${query.toString()}`),
    adminApi<CategoryAmount[]>('/accounts/spending'),
  ]);
  const manage = canManage(user, 'accounts');
  return (
    <>
      <FinTabs on={type ?? null} />
      {manage ? null : <ReadOnlyNotice />}
      <Ledger
        accounts={accounts}
        list={list}
        spending={spending}
        filters={filters}
        manage={manage}
      />
    </>
  );
}
