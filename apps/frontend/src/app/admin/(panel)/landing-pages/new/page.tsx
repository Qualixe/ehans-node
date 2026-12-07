import { type DeliveryOfferDto, type LandingProductChoice, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { LandingEditor } from '@/components/admin/landing/landing-editor';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'New landing page' };

/** Growth → Landing pages → New landing page (its own page, not a popup). */
export default async function NewLandingPage() {
  const [user, products, store] = await Promise.all([
    getCurrentAdmin(),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
    getStoreSettings(),
  ]);
  const manage = canManage(user, 'marketing');
  const deliveryOffers: DeliveryOfferDto[] = [];
  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <LandingEditor
        page={null}
        products={products}
        store={store.name}
        deliveryOffers={deliveryOffers}
        fees={{ inside: store.deliveryInsideDhaka, outside: store.deliveryOutsideDhaka }}
        manage={manage}
      />
    </>
  );
}
