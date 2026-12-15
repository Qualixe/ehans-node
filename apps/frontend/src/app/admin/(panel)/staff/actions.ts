'use server';

import {
  ADMIN_SECTIONS,
  type AccessLevel,
  type AdminPermissions,
  type StaffInput,
  type StaffInviteResult,
  type StaffMember,
} from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface StaffFormState {
  errors?: string[];
  /** added, but the invite couldn't be emailed: the link for the owner to pass on */
  invite?: { name: string; email: string; link: string; error: string | null };
}

/** The invite email went out, or why not + the link to share by hand. */
export type InviteOutcome =
  | { ok: true; emailed: true; email: string }
  | { ok: true; emailed: false; email: string; link: string; error: string | null }
  | { ok: false; error: string };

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
  // new members set their own password from the invite email
  const password = id ? String(form.get('password') ?? '') : '';
  if (password && password !== String(form.get('passwordConfirm') ?? '')) {
    return { errors: ['The two passwords don’t match.'] };
  }
  const body: StaffInput = {
    name: String(form.get('name') ?? '').trim(),
    email: String(form.get('email') ?? '').trim(),
    password: password || null,
    permissions,
  };
  let invite: StaffInviteResult | null = null;
  try {
    if (id)
      await adminApi<StaffMember>(`/staff/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    else
      invite = await adminApi<StaffInviteResult>('/staff', {
        method: 'POST',
        body: JSON.stringify(body),
      });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  if (invite && !invite.emailed && invite.link) {
    return {
      invite: { name: body.name, email: body.email, link: invite.link, error: invite.error },
    };
  }
  await flash(
    id
      ? password
        ? `${body.name} saved. The new password signed them out everywhere.`
        : `${body.name} saved.`
      : `${body.name} added. We emailed ${body.email} a link to set their password.`,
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

/** A new invite link for someone who hasn't set their password (the old link stops working). */
export async function resendInvite(id: string): Promise<InviteOutcome> {
  try {
    const r = await adminApi<StaffInviteResult>(`/staff/${id}/invite`, { method: 'POST' });
    const email = r.member.email ?? '';
    return r.emailed || !r.link
      ? { ok: true, emailed: true, email }
      : { ok: true, emailed: false, email, link: r.link, error: r.error };
  } catch (error) {
    return { ok: false, error: errorMessages(error)[0] ?? 'The invite could not be sent.' };
  }
}
