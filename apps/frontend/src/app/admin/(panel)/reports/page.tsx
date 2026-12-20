import { canView, REPORT_PRESETS, type ReportPreset, type SalesReport } from '@ehans/shared';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReportsView } from '@/components/admin/panel/reports-view';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Reports' };

/** Sales report (client's final demo): orders → sold → profit → delivery balance → final profit. */
export default async function ReportsRoute({ searchParams }: PageProps<'/admin/reports'>) {
  // staff without the Reports section see the dashboard instead (the API refuses the report too)
  if (!canView(await getCurrentAdmin(), 'analytics')) redirect('/admin');
  const sp = await searchParams;
  const preset = (REPORT_PRESETS as readonly string[]).includes(String(sp.preset))
    ? (sp.preset as ReportPreset)
    : '30d';
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = day(sp.from);
  const to = day(sp.to);
  const q = new URLSearchParams({ preset });
  if (preset === 'custom') {
    if (from && to) {
      q.set('from', from);
      q.set('to', to);
    } else q.set('preset', '30d');
  }
  const report = await adminApi<SalesReport>(`/reports?${q.toString()}`);
  return <ReportsView r={report} />;
}
