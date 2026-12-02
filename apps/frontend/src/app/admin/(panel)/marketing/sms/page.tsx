import { type MarketingOverview, canManage, canView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingScreen } from '@/components/admin/marketing/marketing-screen';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'SMS marketing' };

/** Marketing → SMS marketing (demo mkSms): send a campaign, history, abandoned carts. */
export default async function SmsMarketingPage() {
  const [user, d] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MarketingOverview>('/marketing'),
  ]);
  const manage = canManage(user, 'marketing');
  return (
    <>
      <MarketingTabs on="sms" smsGateway={canView(user, 'settings')} />
      {manage ? null : <ReadOnlyNotice />}
      <MarketingScreen d={d} manage={manage} view="sms" />
    </>
  );
}
