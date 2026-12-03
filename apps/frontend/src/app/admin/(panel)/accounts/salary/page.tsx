import { canManage, type MoneyAccount, type PayrollMonth } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { SalaryScreen } from '@/components/admin/finance/salary-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

/** Today on the shop's clock (module-level: reading the clock isn't allowed while rendering). */
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export const metadata: Metadata = { title: 'Salary & bills' };

/** Accounts → Salary & bills: the month's salary sheet (advances, salary) and bills. */
export default async function SalaryRoute({ searchParams }: PageProps<'/admin/accounts/salary'>) {
  const sp = await searchParams;
  const month =
    typeof sp.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : null;
  const [user, data, accounts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<PayrollMonth>(`/accounts/payroll${month ? `?month=${month}` : ''}`),
    adminApi<MoneyAccount[]>('/accounts/money'),
  ]);
  const manage = canManage(user, 'accounts');
  const today = dhakaToday();
  return (
    <>
      <FinTabs on="salary" />
      {manage ? null : <ReadOnlyNotice />}
      <SalaryScreen data={data} accounts={accounts} today={today} manage={manage} />
    </>
  );
}
