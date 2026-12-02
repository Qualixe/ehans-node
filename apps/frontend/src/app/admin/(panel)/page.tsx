import {
  canView,
  DASHBOARD_PRESETS,
  type DashboardOverview,
  type DashboardPreset,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminIcon } from '@/components/admin/icon';
import { DashboardView } from '@/components/admin/panel/dashboard-view';
import { adminHomePath } from '@/lib/admin/menu';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Dashboard' };

/** Dashboard (client's final demo): sales hero + KPIs vs the period before, order flow, charts, team race. */
export default async function DashboardPage({ searchParams }: PageProps<'/admin'>) {
  const user = await getCurrentAdmin();
  // staff without sales figures land on the first section they can use (glowy DashboardController)
  if (!canView(user, 'analytics')) {
    const home = adminHomePath(user);
    if (home !== '/admin') redirect(home);
    return <NoAccess name={user.name} />;
  }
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

function NoAccess({ name }: { name: string }) {
  return (
    <div className="admin-card mx-auto max-w-xl p-10 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber-500/10 text-amber-400">
        <AdminIcon name="shield" className="size-7" />
      </span>
      <h1 className="mt-4 text-xl font-bold text-fg">Welcome, {name}</h1>
      <p className="mt-2 text-sm text-slate-400">
        Your account doesn&apos;t have access to any section yet. Ask the store owner to give you
        permissions under <em>Settings → Staff &amp; permissions</em>.
      </p>
      <Link href="/admin/account" className="admin-btn-secondary mt-6">
        My account
      </Link>
    </div>
  );
}
