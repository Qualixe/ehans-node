import {
  type AdminLandingPage,
  canManage,
  type DeliveryOfferDto,
  type LandingProductChoice,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { DeliveryOffersScreen } from '@/components/admin/coupons/delivery-offers';
import { DiscountTabs } from '@/components/admin/coupons/discount-tabs';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Delivery offers' };

/** Marketing → Discounts → Delivery offers (client's final demo pageDelivery). */
export default async function DeliveryOffersPage() {
  const [user, offers, products, pages, store] = await Promise.all([
    getCurrentAdmin(),
    adminApi<DeliveryOfferDto[]>('/delivery-offers'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    getStoreSettings(),
  ]);
  return (
    <>
      <DiscountTabs on="delivery" coupons={null} offers={offers.length} />
      <DeliveryOffersScreen
        offers={offers}
        products={products}
        landingPages={pages.map((p) => ({
          id: p.id,
          title: p.title,
          slug: p.slug,
          status: p.status,
        }))}
        insideFee={store.deliveryInsideDhaka}
        outsideFee={store.deliveryOutsideDhaka}
        manage={canManage(user, 'marketing')}
      />
    </>
  );
}
