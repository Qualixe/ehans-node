'use server';

import type {
  BdCourierKeyView,
  CourierName,
  CourierSettingsView,
  PathaoSettingsInput,
  SteadfastSettingsInput,
} from '@ehans/shared';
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

/** Settings → Couriers: empty secret fields keep the saved ones. */
export async function saveSteadfast(input: SteadfastSettingsInput) {
  return run(() =>
    adminApi<CourierSettingsView>('/couriers/steadfast', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  );
}

export async function savePathao(input: PathaoSettingsInput) {
  return run(() =>
    adminApi<CourierSettingsView>('/couriers/pathao', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  );
}

export async function removeCourierKeys(courier: CourierName) {
  return run(() => adminApi<CourierSettingsView>(`/couriers/${courier}`, { method: 'DELETE' }));
}

export async function testCourier(courier: CourierName) {
  return run(() => adminApi<{ message: string }>(`/couriers/${courier}/test`, { method: 'POST' }));
}

/** BD Courier fraud-check key (an empty field keeps the saved one). */
export async function saveFraudKey(apiKey: string) {
  return run(() =>
    adminApi<BdCourierKeyView>('/fraud-key', { method: 'PUT', body: JSON.stringify({ apiKey }) }),
  );
}

export async function removeFraudKey() {
  return run(() => adminApi<BdCourierKeyView>('/fraud-key', { method: 'DELETE' }));
}
