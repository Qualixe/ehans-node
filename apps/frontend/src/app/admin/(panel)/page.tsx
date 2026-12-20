import {
  canView,
  DASHBOARD_PRESETS,
  type DashboardOverview,
  type DashboardPreset,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { DashboardView } from '@/components/admin/panel/dashboard-view';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Dashboard' };

/** Dashboard (client's final demo): sales hero + KPIs vs the period before, order flow, charts, team race. */
export default async function DashboardPage({ searchParams }: PageProps<'/admin'>) {
  // every staff member sees the dashboard (only Reports needs the Reports section)
  const user = await getCurrentAdmin();
  const sp = await searchParams;
  const preset = (DASHBOARD_PRESETS as readonly string[]).includes(String(sp.preset))
    ? (sp.preset as DashboardPreset)
    : '7d';
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const q = new URLSearchParams({ preset });
  const from = day(sp.from);
  const to = day(sp.to);
  if (preset === 'custom') {
    if (!from || !to) q.set('preset', '7d');
    else {
      q.set('from', from);
      q.set('to', to);
    }
  }
  const data = await adminApi<DashboardOverview>(`/reports/dashboard?${q.toString()}`);
  const now = new Date();
  const hour = Number(
    now.toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Dhaka' }),
  );
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <DashboardView
      d={data}
      meId={user.id}
      greeting={`${greet}, ${user.name.split(' ')[0]}`}
      dateLine={now.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'Asia/Dhaka',
      })}
      canOrders={canView(user, 'orders')}
    />
  );
}
