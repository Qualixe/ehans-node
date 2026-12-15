'use server';

import { ADMIN_PASSWORD_MIN } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api-client';

export interface InviteState {
  error?: string;
}

/** Staff invite: the new member sets their password, then signs in as usual. */
export async function acceptInvite(
  token: string,
  _prev: InviteState,
  form: FormData,
): Promise<InviteState> {
  const password = String(form.get('password') ?? '');
  if (password.length < ADMIN_PASSWORD_MIN) {
    return { error: `The password must be at least ${ADMIN_PASSWORD_MIN} characters.` };
  }
  if (password !== String(form.get('passwordConfirm') ?? '')) {
    return { error: 'The two passwords don’t match.' };
  }
  try {
    await apiFetch('/admin/auth/invite', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
      cache: 'no-store',
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { error: error.message || 'The password could not be set.' };
  }
  redirect('/admin/login?invited=1');
}
