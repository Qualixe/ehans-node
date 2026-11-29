'use server';

import type { AdminPasswordInput, AdminProfileInput } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface AccountFormState {
  errors?: string[];
}

/** My account: the signed-in admin's own name and email. */
export async function saveProfile(
  _prev: AccountFormState,
  form: FormData,
): Promise<AccountFormState> {
  const body: AdminProfileInput = {
    name: String(form.get('name') ?? '').trim(),
    email: String(form.get('email') ?? '').trim(),
  };
  try {
    await adminApi('/account/profile', { method: 'PUT', body: JSON.stringify(body) });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  await flash('Your details are saved.');
  redirect('/admin/account');
}

/** My account: change password (the API signs out the admin's other devices). */
export async function changePassword(
  _prev: AccountFormState,
  form: FormData,
): Promise<AccountFormState> {
  const body: AdminPasswordInput = {
    currentPassword: String(form.get('currentPassword') ?? ''),
    newPassword: String(form.get('newPassword') ?? ''),
  };
  if (body.newPassword !== String(form.get('newPasswordConfirm') ?? '')) {
    return { errors: ['The two new passwords don’t match.'] };
  }
  try {
    await adminApi('/account/password', { method: 'PUT', body: JSON.stringify(body) });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  await flash('Password changed. Your other devices were signed out.');
  redirect('/admin/account');
}
