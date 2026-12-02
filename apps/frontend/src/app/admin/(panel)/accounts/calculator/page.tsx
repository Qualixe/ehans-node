import type { CashFlowPage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ProfitCalculator } from '@/components/admin/finance/profit-calculator';
import { adminApi } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Profit calculator' };

/** Finance → Profit calculator (demo pageCalc): products' price and cost, inside-Dhaka fee. */
export default async function ProfitCalculatorPage() {
  const [d, store] = await Promise.all([
    adminApi<CashFlowPage>('/accounts/cash-flow?days=1'),
    getStoreSettings(),
  ]);
  return (
    <ProfitCalculator
      products={d.products}
      inside={store.deliveryInsideDhaka}
      outside={store.deliveryOutsideDhaka}
    />
  );
}
