import { type MetaCapiView, type TrackingSettings, canManage, canView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { TrackingScreen } from '@/components/admin/marketing/tracking-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Tracking & pixels' };

/** Marketing → Tracking & pixels: Meta (with Conversions API), TikTok, Google and Clarity. */
export default async function TrackingSettingsPage() {
  const [user, settings, capi] = await Promise.all([
    getCurrentAdmin(),
    adminApi<TrackingSettings>('/settings/tracking'),
    adminApi<MetaCapiView>('/settings/meta-capi'),
  ]);
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      <MarketingTabs on="tracking" smsGateway={canView(user, 'settings')} />
      {readOnly ? <ReadOnlyNotice /> : null}
      <TrackingScreen settings={settings} capi={capi} readOnly={readOnly} />
    </>
  );
}
