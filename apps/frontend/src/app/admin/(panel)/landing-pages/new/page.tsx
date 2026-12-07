import { type AdminLandingPage, type LandingProductChoice, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { LandingEditor } from '@/components/admin/landing/landing-editor';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'New landing page' };

/** Growth → Landing pages → New landing page: product + the admin's own HTML page. */
export default async function NewLandingPage() {
  const [user, pages, products] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    adminApi<LandingProductChoice[]>('/landing-pages/products'),
  ]);
  const manage = canManage(user, 'marketing');
  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <LandingEditor
        page={null}
        products={products}
        takenSlugs={pages.map((p) => p.slug)}
        manage={manage}
      />
    </>
  );
}
