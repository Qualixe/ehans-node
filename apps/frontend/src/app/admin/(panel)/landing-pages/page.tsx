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

export const metadata: Metadata = { title: 'Landing pages' };

/** Growth → Landing pages (demo pageLanding): cards; New / Edit open the editor on its own page. */
export default async function LandingPagesPage() {
  const [user, pages, stats, products] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    adminApi<Record<string, LandingStats>>('/landing-stats'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
  ]);
  const manage = canManage(user, 'marketing');
  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <LandingPagesScreen pages={pages} stats={stats} products={products} manage={manage} />
    </>
  );
}
