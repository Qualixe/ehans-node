'use server';

import type { AdminPasswordInput, AdminProfileInput } from '@ehans/shared';
import { revalidatePath } from 'next/cache';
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

export type AvatarResult = { ok: true; avatar: string | null } | { ok: false; errors: string[] };

/** My account: upload a profile photo (replaces the cartoon face everywhere in the panel). */
export async function uploadAvatar(form: FormData): Promise<AvatarResult> {
  const file = form.get('image');
  if (!(file instanceof File) || file.size === 0) return { ok: false, errors: ['Choose a photo.'] };
  const body = new FormData();
  body.set('image', file, file.name);
  try {
    const res = await adminApi<{ avatar: string | null }>('/account/avatar', {
      method: 'POST',
      body,
    });
    revalidatePath('/admin', 'layout');
    return { ok: true, avatar: res.avatar };
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
}

/** My account: remove the photo (back to the cartoon face). */
export async function removeAvatar(): Promise<AvatarResult> {
  try {
    await adminApi('/account/avatar', { method: 'DELETE' });
    revalidatePath('/admin', 'layout');
    return { ok: true, avatar: null };
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
}
