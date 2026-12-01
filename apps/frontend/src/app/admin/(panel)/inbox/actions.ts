'use server';

import type {
  InboxChannel,
  InboxListPage,
  InboxMessageDto,
  InboxSettingsInput,
  InboxSettingsView,
  InboxThread,
} from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const run = async <T>(fn: () => Promise<T>): Promise<Result<T>> => {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') || 'Something went wrong.' };
  }
};

/** The conversation list (re-read every few seconds by the inbox screen). */
export async function loadInbox(filter: {
  channel?: InboxChannel | '';
  q?: string;
  unread?: boolean;
}) {
  const params = new URLSearchParams();
  if (filter.channel) params.set('channel', filter.channel);
  if (filter.q?.trim()) params.set('q', filter.q.trim().slice(0, 100));
  if (filter.unread) params.set('unread', '1');
  return run(() => adminApi<InboxListPage>(`/inbox?${params.toString()}`));
}

/** Opens a conversation (marks it read). */
export async function loadThread(id: string) {
  return run(() => adminApi<InboxThread>(`/inbox/${encodeURIComponent(id)}`));
}

export async function sendReply(id: string, text: string) {
  return run(() =>
    adminApi<InboxMessageDto>(`/inbox/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  );
}

/** Settings → Inbox: empty secret fields keep the saved ones. */
export async function saveInboxSettings(input: InboxSettingsInput) {
  return run(() =>
    adminApi<InboxSettingsView>('/inbox/settings', { method: 'PUT', body: JSON.stringify(input) }),
  );
}

export async function testInbox() {
  return run(() => adminApi<{ message: string }>('/inbox/settings/test', { method: 'POST' }));
}
