import { canManage, type InboxListPage, type InboxThread } from '@ehans/shared';
import type { Metadata } from 'next';
import { InboxScreen } from '@/components/admin/inbox/inbox-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Inbox' };

/** Messenger, Instagram and WhatsApp conversations in one place (live, no reload). */
export default async function InboxPage({ searchParams }: PageProps<'/admin/inbox'>) {
  const sp = await searchParams;
  const open = typeof sp.c === 'string' && /^[0-9a-f-]{36}$/i.test(sp.c) ? sp.c : null;
  const [user, list, thread] = await Promise.all([
    getCurrentAdmin(),
    adminApi<InboxListPage>('/inbox'),
    open ? adminApi<InboxThread>(`/inbox/${open}`).catch(() => null) : null,
  ]);
  return (
    <InboxScreen
      channel={null}
      initialList={list}
      initialThread={thread}
      canReply={canManage(user, 'orders')}
      canSetUp={canManage(user, 'settings')}
    />
  );
}
