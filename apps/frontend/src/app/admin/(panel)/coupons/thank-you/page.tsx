import { canManage, type LandingProductChoice, type PostOfferSettings } from '@ehans/shared';
import type { Metadata } from 'next';
import { DiscountTabs } from '@/components/admin/coupons/discount-tabs';
import { ThankYouOfferScreen } from '@/components/admin/coupons/thank-you-offer';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Thank-you offer' };

/** Marketing → Discounts → Thank-you offer: the one-time offer on the order confirmation page. */
export default async function ThankYouOfferPage() {
  const [user, settings, products] = await Promise.all([
    getCurrentAdmin(),
    adminApi<PostOfferSettings>('/post-offer'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
  ]);
  return (
    <>
      <DiscountTabs on="thank-you" coupons={null} offers={null} />
      <ThankYouOfferScreen
        settings={settings}
        products={products}
        manage={canManage(user, 'marketing')}
      />
    </>
  );
}
