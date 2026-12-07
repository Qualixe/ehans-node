import {
  type AdminLandingPage,
  type DeliveryOfferDto,
  type LandingProductChoice,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { LandingEditor } from '@/components/admin/landing/landing-editor';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Edit landing page' };

/** Growth → Landing pages → Edit (its own page, not a popup). */
export default async function EditLandingPage({ params }: PageProps<'/admin/landing-pages/[id]'>) {
  const { id } = await params;
  const [user, pages, products, store, deliveryOffers] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
    getStoreSettings(),
    // the editor's "Delivery on this page" line
    adminApi<DeliveryOfferDto[]>('/delivery-offers').catch(() => []),
  ]);
  const page = pages.find((p) => p.id === id);
  if (!page) notFound();
  const manage = canManage(user, 'marketing');
  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <LandingEditor
        key={page.id}
        page={page}
        products={products}
        store={store.name}
        deliveryOffers={deliveryOffers}
        fees={{ inside: store.deliveryInsideDhaka, outside: store.deliveryOutsideDhaka }}
        manage={manage}
      />
    </>
  );
}
