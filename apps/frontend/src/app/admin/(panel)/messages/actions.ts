'use server';

import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

const back = (returnTo: string) =>
  returnTo.startsWith('/admin/messages') ? returnTo : '/admin/messages';

/** Mark read / unread, archive / restore (Content → Messages). */
export async function updateMessage(
  id: string,
  change: { read?: boolean; archived?: boolean },
  returnTo: string,
): Promise<void> {
  try {
    await adminApi(`/messages/${id}`, { method: 'PATCH', body: JSON.stringify(change) });
    if (change.archived !== undefined) {
      await flash(change.archived ? 'Message archived.' : 'Message moved back to the inbox.');
    }
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The message could not be updated.', 'error');
  }
  redirect(back(returnTo));
}

export async function deleteMessage(id: string, returnTo: string): Promise<void> {
  try {
    await adminApi(`/messages/${id}`, { method: 'DELETE' });
    await flash('Message deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The message could not be deleted.', 'error');
  }
  redirect(back(returnTo));
}
