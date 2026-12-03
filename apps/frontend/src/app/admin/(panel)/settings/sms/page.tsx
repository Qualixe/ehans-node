import { canManage, canView, type SmsOverview } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { SmsGatewayScreen } from '@/components/admin/marketing/sms-gateway-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'SMS gateway' };

/** Marketing → SMS gateway (section `settings`): BulkSMSBD key, order messages, the SMS log. */
export default async function SmsSettingsPage() {
  const [user, data] = await Promise.all([getCurrentAdmin(), adminApi<SmsOverview>('/sms')]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {canView(user, 'marketing') ? <MarketingTabs on="smsgw" smsGateway /> : null}
      {readOnly ? <ReadOnlyNotice /> : null}
      <SmsGatewayScreen data={data} readOnly={readOnly} />
    </>
  );
}
