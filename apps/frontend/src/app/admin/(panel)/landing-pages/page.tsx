import {
  type AdminLandingPage,
  type DeliveryOfferDto,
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
  const [user, pages, stats, products, store, deliveryOffers] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    adminApi<Record<string, LandingStats>>('/landing-stats'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
    getStoreSettings(),
    // the editor's "Delivery on this page" line
    adminApi<DeliveryOfferDto[]>('/delivery-offers').catch(() => []),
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
        deliveryOffers={deliveryOffers}
        fees={{ inside: store.deliveryInsideDhaka, outside: store.deliveryOutsideDhaka }}
        manage={manage}
      />
    </>
  );
}
