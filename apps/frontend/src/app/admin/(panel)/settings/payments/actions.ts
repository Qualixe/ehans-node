'use server';

import type { BkashSettingsInput, BkashSettingsView, OrderPaymentInfo } from '@ehans/shared';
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

/** Settings → Payments: bKash credentials (empty secrets keep the saved ones), mode, on/off. */
export async function saveBkashSettings(input: BkashSettingsInput) {
  return run(() =>
    adminApi<BkashSettingsView>('/payments/bkash', { method: 'PUT', body: JSON.stringify(input) }),
  );
}

export async function removeBkashKeys() {
  return run(() => adminApi<BkashSettingsView>('/payments/bkash', { method: 'DELETE' }));
}

export async function testBkash() {
  return run(() => adminApi<{ message: string }>('/payments/bkash/test', { method: 'POST' }));
}

/** The order page's payment box: ask bKash, or refund. */
export async function checkOrderPayment(number: string) {
  return run(() =>
    adminApi<{ message: string; info: OrderPaymentInfo }>(
      `/order-payments/${encodeURIComponent(number)}/check`,
      { method: 'POST' },
    ),
  );
}

export async function refundOrderPayment(number: string, reason: string) {
  return run(() =>
    adminApi<{ message: string; info: OrderPaymentInfo }>(
      `/order-payments/${encodeURIComponent(number)}/refund`,
      { method: 'POST', body: JSON.stringify({ reason }) },
    ),
  );
}
