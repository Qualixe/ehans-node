'use server';

import type { PushSettingsView, PushTestResult } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

type Result<T> = { ok: true; data: T } | { ok: false; errors: string[] };

const run = async <T>(fn: () => Promise<T>): Promise<Result<T>> => {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
};

/** Settings → Push notifications: the Firebase service account JSON. */
export async function savePushSettings(serviceAccount: string) {
  return run(() =>
    adminApi<PushSettingsView>('/push/settings', {
      method: 'PUT',
      body: JSON.stringify({ serviceAccount }),
    }),
  );
}

export async function removePushSettings() {
  return run(() => adminApi<PushSettingsView>('/push/settings', { method: 'DELETE' }));
}

/** Sends a test notification to the signed-in admin's own phones. */
export async function sendTestPush() {
  return run(() => adminApi<PushTestResult>('/push/test', { method: 'POST' }));
}
