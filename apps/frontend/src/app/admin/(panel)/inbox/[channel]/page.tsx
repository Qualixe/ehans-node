import {
  canManage,
  INBOX_CHANNEL_LABELS,
  INBOX_CHANNELS,
  type InboxChannel,
  type InboxListPage,
  type InboxThread,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InboxScreen } from '@/components/admin/inbox/inbox-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

const isChannel = (v: string): v is InboxChannel =>
  (INBOX_CHANNELS as readonly string[]).includes(v);

export async function generateMetadata({
  params,
}: PageProps<'/admin/inbox/[channel]'>): Promise<Metadata> {
  const { channel } = await params;
  return { title: isChannel(channel) ? `${INBOX_CHANNEL_LABELS[channel]} · Inbox` : 'Inbox' };
}

/** One channel's tab of the Inbox: /admin/inbox/messenger | instagram | whatsapp. */
export default async function ChannelInboxPage({
  params,
  searchParams,
}: PageProps<'/admin/inbox/[channel]'>) {
  const [{ channel }, sp] = await Promise.all([params, searchParams]);
  if (!isChannel(channel)) notFound();
  const open = typeof sp.c === 'string' && /^[0-9a-f-]{36}$/i.test(sp.c) ? sp.c : null;
  const [user, list, thread] = await Promise.all([
    getCurrentAdmin(),
    adminApi<InboxListPage>(`/inbox?channel=${channel}`),
    open ? adminApi<InboxThread>(`/inbox/${open}`).catch(() => null) : null,
  ]);
  return (
    <InboxScreen
      channel={channel}
      initialList={list}
      initialThread={thread}
      canReply={canManage(user, 'orders')}
      canSetUp={canManage(user, 'settings')}
    />
  );
}
