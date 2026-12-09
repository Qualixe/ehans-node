import { type EmailSettingsView, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { EmailSettingsCard } from '@/components/admin/email-settings-card';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Email settings' };

/** Settings → Email: the store's mailbox that emails the team (new contact page messages). */
export default async function EmailSettingsPage() {
  const [user, view] = await Promise.all([
    getCurrentAdmin(),
    adminApi<EmailSettingsView>('/email'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Email"
        description="Your store's mailbox sends an email to your team for every new message from the contact page."
      />
      <EmailSettingsCard initial={view} readOnly={readOnly} />
    </>
  );
}
