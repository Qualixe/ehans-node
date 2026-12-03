import {
  type CategoryAmount,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type MoneyAccount,
  type TransactionsPage,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { Ledger, type LedgerFilters } from '@/components/admin/finance/ledger';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Income & expenses' };

/** Finance → Income & expenses (demo pageLedger): balances, entries, add an entry, spending. */
export default async function LedgerPage({
  searchParams,
}: PageProps<'/admin/accounts/transactions'>) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const type = str('type') === 'income' || str('type') === 'expense' ? str('type') : undefined;
  const cats: Record<string, unknown> =
    type === 'income' ? INCOME_CATEGORIES : type === 'expense' ? EXPENSE_CATEGORIES : {};
  const filters: LedgerFilters = {
    type: type as LedgerFilters['type'],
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
      <FinTabs on={type === 'income' ? 'income' : type === 'expense' ? 'expense' : null} />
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
