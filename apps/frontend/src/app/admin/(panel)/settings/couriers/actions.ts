'use server';

import type {
  CarrybeeSettingsInput,
  CourierDefaults,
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

export async function saveCarrybee(input: CarrybeeSettingsInput) {
  return run(() =>
    adminApi<CourierSettingsView>('/couriers/carrybee', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  );
}

/** Booking defaults for a courier: parcel weight and rider note. */
export async function saveCourierDefaults(courier: CourierName, input: CourierDefaults) {
  return run(() =>
    adminApi<CourierSettingsView>(`/couriers/${courier}/defaults`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  );
}

/** A new webhook secret for a courier (the old one stops working), or the webhook off. */
export async function setCourierWebhook(courier: CourierName, on: boolean) {
  return run(() =>
    adminApi<CourierSettingsView>(`/couriers/${courier}/webhook`, {
      method: 'PUT',
      body: JSON.stringify({ on }),
    }),
  );
}
