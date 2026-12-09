'use server';

import type { EmailSettingsInput, EmailSettingsView } from '@ehans/shared';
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

/** Settings → Email (an empty password keeps the saved one). */
export async function saveEmailSettings(input: EmailSettingsInput) {
  return run(() =>
    adminApi<EmailSettingsView>('/email', { method: 'PUT', body: JSON.stringify(input) }),
  );
}

/** Sends a test email to the recipients with the saved settings. */
export async function sendTestEmail() {
  return run(() => adminApi<EmailSettingsView>('/email/test', { method: 'POST' }));
}

export async function removeEmailPassword() {
  return run(() => adminApi<EmailSettingsView>('/email/password', { method: 'DELETE' }));
}
