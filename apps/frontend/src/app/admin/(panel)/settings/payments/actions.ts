'use server';

import type {
  BkashSettingsInput,
  BkashSettingsView,
  ManualPaymentSettings,
  NagadSettingsInput,
  NagadSettingsView,
  OrderPaymentInfo,
  SslcommerzSettingsInput,
  SslcommerzSettingsView,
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

/** Send Money: staff found (or didn't find) the TrxID in the bKash / Nagad app. */
export async function confirmManualPayment(number: string, received: boolean) {
  return run(() =>
    adminApi<{ message: string; info: OrderPaymentInfo }>(
      `/order-payments/${encodeURIComponent(number)}/manual`,
      { method: 'POST', body: JSON.stringify({ received }) },
    ),
  );
}

/** Settings → Payments → Send Money: the bKash / Nagad numbers shown at checkout. */
export async function saveManualPayments(input: ManualPaymentSettings) {
  return run(() =>
    adminApi<ManualPaymentSettings>('/payments/manual', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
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

/** Nagad: merchant ID / number and the key pair (empty keys keep the saved ones). */
export async function saveNagadSettings(input: NagadSettingsInput) {
  return run(() =>
    adminApi<NagadSettingsView>('/payments/nagad', { method: 'PUT', body: JSON.stringify(input) }),
  );
}

export async function removeNagadKeys() {
  return run(() => adminApi<NagadSettingsView>('/payments/nagad', { method: 'DELETE' }));
}

export async function testNagad() {
  return run(() => adminApi<{ message: string }>('/payments/nagad/test', { method: 'POST' }));
}

/** SSLCommerz: store ID and password (an empty password keeps the saved one). */
export async function saveSslSettings(input: SslcommerzSettingsInput) {
  return run(() =>
    adminApi<SslcommerzSettingsView>('/payments/sslcommerz', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  );
}

export async function removeSslKeys() {
  return run(() => adminApi<SslcommerzSettingsView>('/payments/sslcommerz', { method: 'DELETE' }));
}

export async function testSsl() {
  return run(() => adminApi<{ message: string }>('/payments/sslcommerz/test', { method: 'POST' }));
}
