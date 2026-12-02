import {
  REPORT_PERIODS,
  REPORT_TABS,
  type ReportPage,
  type ReportPeriod,
  type ReportTab,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { ReportsView } from '@/components/admin/panel/reports-view';
import { adminApi } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Reports' };

/** Reports (order-panel demo): daily P&L, products, districts, sources, couriers, teams, status. */
export default async function ReportsRoute({ searchParams }: PageProps<'/admin/reports'>) {
  const sp = await searchParams;
  const tab: ReportTab =
    typeof sp.tab === 'string' && sp.tab in REPORT_TABS ? (sp.tab as ReportTab) : 'daily';
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = day(sp.from);
  const to = day(sp.to);
  const n = Number(sp.days);
  const days: ReportPeriod = (REPORT_PERIODS as readonly number[]).includes(n)
    ? (n as ReportPeriod)
    : 30;
  const q = new URLSearchParams({ tab });
  if (from && to) {
    q.set('from', from);
    q.set('to', to);
  } else q.set('days', String(days));
  const report = await adminApi<ReportPage>(`/reports?${q.toString()}`);
  return <ReportsView r={report} />;
}
