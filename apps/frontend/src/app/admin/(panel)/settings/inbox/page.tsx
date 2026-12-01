import { canManage, type InboxSettingsView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { InboxSettingsForm } from '@/components/admin/inbox/inbox-settings-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { getPublicEnv } from '@/lib/env';

export const metadata: Metadata = { title: 'Inbox settings' };

/** Settings → Inbox: connect Messenger, Instagram and WhatsApp (Meta webhook + tokens). */
export default async function InboxSettingsPage() {
  const [user, view] = await Promise.all([
    getCurrentAdmin(),
    adminApi<InboxSettingsView>('/inbox/settings'),
  ]);
  const readOnly = !canManage(user, 'settings');
  // where Meta sends messages: the public API address of this site
  const webhookUrl = `${getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/webhooks/meta`;
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Inbox"
        description="Connect Messenger, Instagram and WhatsApp so their messages arrive in Inbox and staff can reply from here."
      />
      <InboxSettingsForm initial={view} webhookUrl={webhookUrl} readOnly={readOnly} />
    </>
  );
}
