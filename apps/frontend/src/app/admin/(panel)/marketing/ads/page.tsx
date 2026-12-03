import { type MarketingOverview, canManage, canView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingScreen } from '@/components/admin/marketing/marketing-screen';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Facebook history' };

/** Marketing → Facebook history: ad KPIs and the read-only campaign history. */
export default async function AdsHistoryPage() {
  const [user, d] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MarketingOverview>('/marketing'),
  ]);
  const manage = canManage(user, 'marketing');
  return (
    <>
      <MarketingTabs on="ads" smsGateway={canView(user, 'settings')} />
      {manage ? null : <ReadOnlyNotice />}
      <MarketingScreen d={d} manage={manage} view="ads" />
    </>
  );
}
