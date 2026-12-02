'use server';

import type { TwoFactorSetup } from '@ehans/shared';
import { errorMessages } from './form-errors';
import { adminApi } from './session';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(path: string, body?: unknown): Promise<Result<T>> {
  try {
    const data = await adminApi<T>(path, {
      method: 'POST',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') || 'Something went wrong.' };
  }
}

/** My account → Two-step login: a new key for the authenticator app (not on until confirmed). */
export async function startTwoStep(): Promise<Result<TwoFactorSetup>> {
  return run('/account/two-step/setup');
}

export async function confirmTwoStep(code: string): Promise<Result<null>> {
  return run('/account/two-step/confirm', { code });
}

export async function disableTwoStep(code: string): Promise<Result<null>> {
  return run('/account/two-step/disable', { code });
}
