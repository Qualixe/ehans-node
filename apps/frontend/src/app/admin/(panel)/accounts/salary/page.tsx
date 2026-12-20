import { type AccountsMonth, canManage, type MoneyAccount, type PayrollMonth } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MONTH_RE } from '@/components/admin/finance/ac-bits';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { SalaryScreen } from '@/components/admin/finance/salary-screen';
import { dhakaToday } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Salary' };

/** Accounts → Salary (client's Accounts demo acSalary): the month's salary sheet and the owner's salary. */
export default async function SalaryRoute({ searchParams }: PageProps<'/admin/accounts/salary'>) {
  const sp = await searchParams;
  const month = typeof sp.month === 'string' && MONTH_RE.test(sp.month) ? sp.month : null;
  const [user, data, accounts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<PayrollMonth>(`/accounts/payroll${month ? `?month=${month}` : ''}`),
    adminApi<MoneyAccount[]>('/accounts/money'),
  ]);
  // owner withdrawals in the month shown (a future month has none yet)
  const [entries, store] = await Promise.all([
    adminApi<AccountsMonth>(`/accounts/month?month=${data.month}`),
    getStoreSettings(),
  ]);
  const ownerTaken =
    data.month > data.current
      ? 0
      : entries.entries
          .filter((t) => t.type === 'expense' && t.category === 'withdrawal')
          .reduce((n, t) => n + t.amount, 0);
  const manage = canManage(user, 'accounts');
  return (
    <>
      <FinTabs on="salary" />
      {manage ? null : <ReadOnlyNotice />}
      <SalaryScreen
        data={data}
        accounts={accounts}
        today={dhakaToday()}
        manage={manage}
        plan={entries.plan}
        ownerTaken={ownerTaken}
        storeName={store.name}
        ownerFallback={user.role === 'owner' ? user.name : 'Owner'}
      />
    </>
  );
}
