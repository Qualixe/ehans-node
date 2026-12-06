'use server';

import type {
  SmsGatewayId,
  SmsLogRow,
  SmsSendResult,
  SmsSettingsInput,
  SmsSettingsView,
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

/** Settings → SMS: key (empty keeps the saved one), sender ID, order messages. */
export async function saveSmsSettings(input: SmsSettingsInput) {
  return run(() =>
    adminApi<SmsSettingsView>('/sms/settings', { method: 'PUT', body: JSON.stringify(input) }),
  );
}

export async function removeSmsKey() {
  return run(() => adminApi<SmsSettingsView>('/sms/key', { method: 'DELETE' }));
}

/** A test SMS through `gateway` (default: the active one). */
export async function sendTestSms(phone: string, gateway?: SmsGatewayId) {
  return run(() =>
    adminApi<SmsSendResult>('/sms/test', {
      method: 'POST',
      body: JSON.stringify({ phone, ...(gateway ? { gateway } : {}) }),
    }),
  );
}

/** Saves one of the other gateways (a secret left empty keeps the saved one). */
export async function saveSmsGateway(
  id: Exclude<SmsGatewayId, 'bulksmsbd'>,
  values: Record<string, string>,
) {
  return run(() =>
    adminApi<SmsSettingsView>(`/sms/gateways/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }),
  );
}

/** Makes a connected gateway the one that sends every SMS. */
export async function setSmsProvider(provider: SmsGatewayId) {
  return run(() =>
    adminApi<SmsSettingsView>('/sms/provider', {
      method: 'PUT',
      body: JSON.stringify({ provider }),
    }),
  );
}

/** The order's SMS box: history and a message to the customer. */
export async function getOrderSms(number: string) {
  return run(() => adminApi<SmsLogRow[]>(`/sms/orders/${encodeURIComponent(number)}`));
}

export async function sendOrderSms(number: string, phone: string, message: string) {
  return run(() =>
    adminApi<SmsSendResult>('/sms/send', {
      method: 'POST',
      body: JSON.stringify({ phone, message, orderNumber: number }),
    }),
  );
}
