import { type AccountStatement, type MoneyAccount, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { AccountsScreen } from '@/components/admin/finance/accounts-screen';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Cash book' };

/** Accounts → Cash book (Accounts demo, with the old Bank & cash screen): balances, one account's statement, transfers. */
export default async function AccountsPage({ searchParams }: PageProps<'/admin/accounts/cash-book'>) {
  const sp = await searchParams;
  const [user, accounts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MoneyAccount[]>('/accounts/money'),
  ]);
  const active = accounts.filter((a) => a.isActive);
  const chosen =
    accounts.find((a) => a.id === sp.account) ??
    active.find((a) => a.kind === 'bank') ??
    active[0] ??
    accounts[0];
  const statement = chosen
    ? await adminApi<AccountStatement>(`/accounts/money/${chosen.id}/statement`)
    : null;
  const manage = canManage(user, 'accounts');
  return (
    <>
      <FinTabs on="book" />
      {manage ? null : <ReadOnlyNotice />}
      <AccountsScreen accounts={accounts} statement={statement} manage={manage} />
    </>
  );
}
