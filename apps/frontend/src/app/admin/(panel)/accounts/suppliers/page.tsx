import {
  type AccountsPlan,
  canManage,
  type MoneyAccount,
  type SupplierProduct,
  type SuppliersPage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { SuppliersScreen } from '@/components/admin/finance/suppliers-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

/** Today on the shop's clock (module-level: reading the clock isn't allowed while rendering). */
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

export const metadata: Metadata = { title: 'Suppliers' };

/** Accounts → Suppliers: who products are bought from, what they supply and purchases. */
export default async function SuppliersRoute({
  searchParams,
}: PageProps<'/admin/accounts/suppliers'>) {
  const sp = await searchParams;
  const [user, page, products, accounts, plan] = await Promise.all([
    getCurrentAdmin(),
    adminApi<SuppliersPage>('/accounts/suppliers'),
    adminApi<SupplierProduct[]>('/accounts/suppliers/products'),
    adminApi<MoneyAccount[]>('/accounts/money'),
    adminApi<AccountsPlan>('/accounts/plan'),
  ]);
  const manage = canManage(user, 'accounts');
  const today = dhakaToday();
  return (
    <>
      <FinTabs on="suppliers" />
      {manage ? null : <ReadOnlyNotice />}
      <SuppliersScreen
        page={page}
        products={products}
        accounts={accounts}
        today={today}
        plan={plan}
        manage={manage}
        openBuy={sp.buy === '1'}
      />
    </>
  );
}
