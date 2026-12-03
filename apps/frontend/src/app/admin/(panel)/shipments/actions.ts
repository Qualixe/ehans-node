'use server';

import type { CourierPreferencesInput } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export async function saveCourierPreferences(
  input: CourierPreferencesInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await adminApi('/couriers/preferences', { method: 'PUT', body: JSON.stringify(input) });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') || 'Could not save.' };
  }
}
