import { canManage, type MoneyAccount, type StockChoice, type SuppliersPage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { SuppliersScreen } from '@/components/admin/finance/suppliers-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

/** Today on the shop's clock (module-level: reading the clock isn't allowed while rendering). */
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export const metadata: Metadata = { title: 'Suppliers' };

/** Accounts → Suppliers: who stock is bought from, purchases and dues. */
export default async function SuppliersRoute({
  searchParams,
}: PageProps<'/admin/accounts/suppliers'>) {
  const sp = await searchParams;
  const [user, page, choices, accounts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<SuppliersPage>('/accounts/suppliers'),
    adminApi<StockChoice[]>('/accounts/suppliers/products'),
    adminApi<MoneyAccount[]>('/accounts/money'),
  ]);
  const manage = canManage(user, 'accounts');
  const today = dhakaToday();
  return (
    <>
      <FinTabs on="suppliers" />
      {manage ? null : <ReadOnlyNotice />}
      <SuppliersScreen
        page={page}
        choices={choices}
        accounts={accounts}
        today={today}
        manage={manage}
        openBuy={sp.buy === '1'}
      />
    </>
  );
}
