import { canManage, canView, type SeoSettings } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { SeoScreen } from '@/components/admin/marketing/seo-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getPublicEnv } from '@/lib/env';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Marketing · SEO' };

/** Marketing → SEO (client's final demo mkSeo): titles, verification, share image, redirects. */
export default async function SeoPage() {
  const [user, seo] = await Promise.all([
    getCurrentAdmin(),
    adminApi<SeoSettings>('/settings/seo'),
  ]);
  // adminApi() already awaited connection(), so the short-lived store cache is safe here
  const store = await getStoreSettings();
  const manage = canManage(user, 'marketing');
  return (
    <>
      <MarketingTabs on="seo" smsGateway={canView(user, 'settings')} />
      {manage ? null : <ReadOnlyNotice />}
      <SeoScreen
        seo={seo}
        site={getPublicEnv().NEXT_PUBLIC_SITE_URL}
        storeName={store.name}
        manage={manage}
      />
    </>
  );
}
