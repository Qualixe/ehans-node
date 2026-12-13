'use server';

import type { BdCourierKeyView, FraudSource } from '@ehans/shared';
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

/** BD Courier fraud-check key (an empty field keeps the saved one). */
export async function saveFraudKey(apiKey: string) {
  return run(() =>
    adminApi<BdCourierKeyView>('/fraud-key', { method: 'PUT', body: JSON.stringify({ apiKey }) }),
  );
}

export async function removeFraudKey() {
  return run(() => adminApi<BdCourierKeyView>('/fraud-key', { method: 'DELETE' }));
}

/** Fraud checker → Integrations: the source every fraud check uses. */
export async function setFraudSource(source: FraudSource) {
  return run(() =>
    adminApi<BdCourierKeyView>('/fraud-key/source', {
      method: 'PUT',
      body: JSON.stringify({ source }),
    }),
  );
}

/** Fraud checker on/off: off = no courier history lookups anywhere. */
export async function setFraudOn(on: boolean) {
  return run(() =>
    adminApi<BdCourierKeyView>('/fraud-key/on', { method: 'PUT', body: JSON.stringify({ on }) }),
  );
}
