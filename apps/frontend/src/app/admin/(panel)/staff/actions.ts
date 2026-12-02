'use server';

import {
  ADMIN_SECTIONS,
  type AccessLevel,
  type AdminPermissions,
  type StaffInput,
  type StaffMember,
} from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface StaffFormState {
  errors?: string[];
}

/** Add (id null) or edit a staff member; the API checks that the caller is the owner. */
export async function saveStaff(
  id: string | null,
  _prev: StaffFormState,
  form: FormData,
): Promise<StaffFormState> {
  const permissions: AdminPermissions = {};
  for (const section of ADMIN_SECTIONS) {
    const level = form.get(`perm_${section}`);
    if (level === 'view' || level === 'manage') permissions[section] = level as AccessLevel;
  }
  const password = String(form.get('password') ?? '');
  if (password && password !== String(form.get('passwordConfirm') ?? '')) {
    return { errors: ['The two passwords don’t match.'] };
  }
  const body: StaffInput = {
    name: String(form.get('name') ?? '').trim(),
    email: String(form.get('email') ?? '').trim(),
    password: password || null,
    permissions,
  };
  try {
    await adminApi<StaffMember>(id ? `/staff/${id}` : '/staff', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  await flash(
    id
      ? password
        ? `${body.name} saved. The new password signed them out everywhere.`
        : `${body.name} saved.`
      : `${body.name} added. They can sign in at /admin with their email and password.`,
  );
  redirect('/admin/staff');
}

export async function signOutStaff(id: string): Promise<void> {
  try {
    const { sessions } = await adminApi<{ sessions: number }>(`/staff/${id}/sign-out`, {
      method: 'POST',
    });
    await flash(
      sessions
        ? `Signed out of ${sessions} ${sessions === 1 ? 'device' : 'devices'}.`
        : 'They weren’t signed in anywhere.',
    );
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'Could not sign them out.', 'error');
  }
  redirect('/admin/staff');
}

export async function removeStaff(id: string): Promise<void> {
  try {
    await adminApi(`/staff/${id}`, { method: 'DELETE' });
    await flash('Staff member removed.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The staff member could not be removed.', 'error');
  }
  redirect('/admin/staff');
}

/** Lost phone: turns a member's two-step login off (they set it up again if the store requires it). */
export async function resetTwoStep(id: string): Promise<void> {
  try {
    await adminApi(`/staff/${id}/two-step-reset`, { method: 'POST' });
    await flash(
      'Two-step login reset. They were signed out and set it up again at the next sign-in.',
    );
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'Could not reset it.', 'error');
  }
  redirect('/admin/staff');
}
