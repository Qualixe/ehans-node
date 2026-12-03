'use server';

import type { SmsAudience } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

type Result = { ok: true } | { ok: false; error: string };

async function call(path: string, method: 'POST', body?: object): Promise<Result> {
  try {
    await adminApi(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
}

/** Real messages; `expected` is the number of people the sender confirmed. */
export async function sendSmsCampaign(body: {
  audience: SmsAudience;
  message: string;
  expected: number;
}): Promise<Result> {
  return call('/marketing/sms', 'POST', body);
}
