import { type MarketingOverview, canManage, canView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { MarketingScreen } from '@/components/admin/marketing/marketing-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Marketing' };

/** Growth → Marketing (demo pageMarketing): KPIs, ad campaigns, SMS campaigns. */
export default async function MarketingPage() {
  const [user, d] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MarketingOverview>('/marketing'),
  ]);
  const manage = canManage(user, 'marketing');
  return (
    <>
      <MarketingTabs on="campaigns" smsGateway={canView(user, 'settings')} />
      {manage ? null : <ReadOnlyNotice />}
      <MarketingScreen d={d} manage={manage} />
    </>
  );
}
