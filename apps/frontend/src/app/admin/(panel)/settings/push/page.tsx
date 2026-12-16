import { type PushSettingsView, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PushSettingsCard } from '@/components/admin/push-settings-card';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Push notifications' };

/** Settings → Push notifications: Firebase key so the admin app gets instant alerts. */
export default async function PushSettingsPage() {
  const [user, view] = await Promise.all([
    getCurrentAdmin(),
    adminApi<PushSettingsView>('/push/settings'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Push notifications"
        description="Instant alerts on the Ehans Admin app: new orders, Send Money to check, inbox messages, reviews and comments, even when the app is closed."
      />
      <PushSettingsCard initial={view} readOnly={readOnly} />
    </>
  );
}
