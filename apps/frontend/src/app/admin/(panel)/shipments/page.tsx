import { canManage, canView, type CourierSettingsView, type ShipmentsPage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CourierSetup } from '@/components/admin/panel/courier-setup';
import { ShipmentsScreen } from '@/components/admin/panel/ops-pages';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Couriers' };

/** Couriers (client's final demo): connect couriers and set the rules, or follow parcels and COD. */
export default async function ShipmentsRoute({ searchParams }: PageProps<'/admin/shipments'>) {
  const sp = await searchParams;
  const tab = sp.tab === 'parcels' ? 'parcels' : 'setup';
  const user = await getCurrentAdmin();
  const [data, view] = await Promise.all([
    adminApi<ShipmentsPage>('/ops/shipments'),
    canView(user, 'settings') ? adminApi<CourierSettingsView>('/couriers') : Promise.resolve(null),
  ]);
  return (
    <>
      <div className="tabs" style={{ width: 'max-content', maxWidth: '100%' }}>
        <Link href="/admin/shipments" className={tab === 'setup' ? 'on' : undefined}>
          Courier setup
        </Link>
        <Link href="/admin/shipments?tab=parcels" className={tab === 'parcels' ? 'on' : undefined}>
          Parcels &amp; COD
        </Link>
      </div>
      {tab === 'setup' ? (
        <CourierSetup view={view} data={data} manage={canManage(user, 'settings')} />
      ) : (
        <ShipmentsScreen data={data} manage={canManage(user, 'orders')} />
      )}
    </>
  );
}
