'use server';

import type { AdCampaignInput, SmsAudience } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

type Result = { ok: true } | { ok: false; error: string };

async function call(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body?: object,
): Promise<Result> {
  try {
    await adminApi(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
}

const campaign = (id: string) => `/marketing/campaigns/${encodeURIComponent(id)}`;

/** Add (id null) or edit an ad campaign record. */
export async function saveCampaign(id: string | null, body: AdCampaignInput): Promise<Result> {
  return id ? call(campaign(id), 'PUT', body) : call('/marketing/campaigns', 'POST', body);
}

export async function setCampaignActive(id: string, isActive: boolean): Promise<Result> {
  return call(`${campaign(id)}/active`, 'PUT', { isActive });
}

export async function deleteCampaign(id: string): Promise<Result> {
  return call(campaign(id), 'DELETE');
}

/** Real messages; `expected` is the number of people the sender confirmed. */
export async function sendSmsCampaign(body: {
  audience: SmsAudience;
  message: string;
  expected: number;
}): Promise<Result> {
  return call('/marketing/sms', 'POST', body);
}
