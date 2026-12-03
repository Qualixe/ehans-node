import {
  type AdminLandingPage,
  type LandingProductChoice,
  type LandingStats,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { LandingPagesScreen } from '@/components/admin/landing/landing-pages-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Landing pages' };

/** Growth → Landing pages (demo pageLanding): cards, and the editor in a popup. */
export default async function LandingPagesPage() {
  const [user, pages, stats, products, store] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    adminApi<Record<string, LandingStats>>('/landing-stats'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
    getStoreSettings(),
  ]);
  const manage = canManage(user, 'marketing');
  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <LandingPagesScreen
        pages={pages}
        stats={stats}
        products={products}
        store={store.name}
        manage={manage}
      />
    </>
  );
}
