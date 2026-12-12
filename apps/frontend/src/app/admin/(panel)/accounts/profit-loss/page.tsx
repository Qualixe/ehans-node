import { CASH_FLOW_DAYS, type CashFlowDays, type CashFlowPage } from '@ehans/shared';
import type { Metadata } from 'next';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { ProfitCashFlow } from '@/components/admin/finance/profit-cash-flow';
import { adminApi } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Profit & cash flow' };

/** Accounts → Profit & cash flow (demo pageProfit): today, last 7 or last 30 days. */
export default async function ProfitCashFlowPage({
  searchParams,
}: PageProps<'/admin/accounts/profit-loss'>) {
  const sp = await searchParams;
  const days = (CASH_FLOW_DAYS as readonly number[]).includes(Number(sp.days))
    ? (Number(sp.days) as CashFlowDays)
    : 30;
  const d = await adminApi<CashFlowPage>(`/accounts/cash-flow?days=${days}`);
  return (
    <>
      <FinTabs on={null} />
      <ProfitCashFlow d={d} />
    </>
  );
}
