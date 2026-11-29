import { PL_PERIOD_ORDER, PL_PERIODS, type PlPeriod, type ProfitAndLoss } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { dayLabel } from '@/components/admin/transactions-table';
import { PageHeader } from '@/components/admin/ui';
import { money } from '@/lib/admin/format';
import { adminApi } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Profit & loss' };

function Line({
  label,
  value,
  minus = false,
  strong = false,
  hint,
}: {
  label: ReactNode;
  value: number;
  minus?: boolean;
  strong?: boolean;
  hint?: string;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 px-6 py-2.5 ${strong ? 'border-t border-ink-700 py-3.5' : ''}`}
    >
      <span className={strong ? 'font-bold text-fg' : 'text-slate-300'}>
        {label}
        {hint ? <span className="ml-2 text-xs text-slate-500">{hint}</span> : null}
      </span>
      <span
        className={`tabular-nums ${strong ? `text-lg font-extrabold ${value < 0 ? 'text-rose-400' : 'text-fg'}` : minus ? 'text-rose-300' : 'text-slate-200'}`}
      >
        {money(minus ? -Math.abs(value) : value)}
      </span>
    </div>
  );
}

/** Accounts → Profit & loss: order profit, expenses and the net result for a period. */
export default async function ProfitLossPage({
  searchParams,
}: PageProps<'/admin/accounts/profit-loss'>) {
  const sp = await searchParams;
  const period: PlPeriod = (Object.keys(PL_PERIODS) as PlPeriod[]).includes(sp.period as PlPeriod)
    ? (sp.period as PlPeriod)
    : 'this_month';
  const pl = await adminApi<ProfitAndLoss>(`/accounts/profit-loss?period=${period}`);
  const o = pl.orders;

  return (
    <>
      <PageHeader
        title="Profit & loss"
        description={`${dayLabel(pl.from)} – ${dayLabel(pl.to)}. Orders count on the day they were placed, expenses on their date.`}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {PL_PERIOD_ORDER.map((value) => (
          <Link
            key={value}
            href={`/admin/accounts/profit-loss?period=${value}`}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${period === value ? 'bg-blue-600 text-white ring-blue-600' : 'text-slate-300 ring-ink-600 hover:bg-ink-800'}`}
          >
            {PL_PERIODS[value]}
          </Link>
        ))}
      </div>

      {pl.missingCost ? (
        <div
          className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300"
          role="note"
        >
          {pl.missingCost} sold {pl.missingCost === 1 ? 'line has' : 'lines have'} no “cost per
          item”, so their product cost counts as ৳0 and profit looks higher than it is. Set costs on
          the products to fix it.
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-12">
        <section className="admin-card overflow-hidden xl:col-span-7">
          <h2 className="border-b border-ink-700 px-6 py-4 font-bold text-fg">Statement</h2>
          <div className="py-2">
            <Line
              label="Sales"
              value={o.revenue}
              hint={`${o.delivered} delivered${o.returned ? `, ${o.returned} returned` : ''}`}
            />
            <Line label="Product cost" value={o.productCost} minus />
            <Line label="Courier charges & COD fee" value={o.courier} minus />
            {o.returnLoss ? <Line label="Return losses" value={o.returnLoss} minus /> : null}
            <Line label="Gross profit from orders" value={o.grossProfit} strong />
            {pl.expenses.map((e) => (
              <Line
                key={e.category}
                label={
                  <Link
                    href={`/admin/accounts/transactions?type=expense&category=${e.category}&from=${pl.from}&to=${pl.to}`}
                    className="hover:text-blue-300"
                  >
                    {e.label}
                  </Link>
                }
                value={e.amount}
                minus
              />
            ))}
            {pl.expenses.length ? null : (
              <p className="px-6 py-2.5 text-sm text-slate-500">
                No expenses recorded in this period.
              </p>
            )}
            {pl.otherIncome ? <Line label="Other income" value={pl.otherIncome} /> : null}
            <Line label="Net profit" value={pl.netProfit} strong />
          </div>
        </section>

        <div className="space-y-6 xl:col-span-5">
          <section className="admin-card p-6">
            <h2 className="font-bold text-fg">How it&rsquo;s worked out</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-400">
              <li>Sales: delivered orders (and advances kept on returns) placed in the period.</li>
              <li>Product cost: each variant&rsquo;s “cost per item”.</li>
              <li>Courier: the booked charge (else the delivery fee) plus 1% COD fee.</li>
              <li>
                Pending, confirmed and shipped orders count once they&rsquo;re delivered or
                returned.
              </li>
            </ul>
          </section>
          {pl.notInProfit.length ? (
            <section className="admin-card overflow-hidden">
              <h2 className="border-b border-ink-700 px-6 py-4 font-bold text-fg">
                Recorded, but not profit
              </h2>
              <div className="py-2">
                {pl.notInProfit.map((n) => (
                  <Line key={n.label} label={n.label} value={n.amount} />
                ))}
              </div>
              <p className="px-6 pb-4 text-xs text-slate-500">
                Stock is counted when it sells; payouts are already in Sales; owner money
                isn&rsquo;t income or cost.
              </p>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
