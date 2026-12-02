'use server';

import type { StaffMember, StaffRole, StaffRoleInput } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(path: string, method: string, body?: unknown): Promise<Result<T>> {
  try {
    const data = await adminApi<T>(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') || 'Could not save.' };
  }
}

/** Settings → Roles & access (owner only; the API checks it again). */
export async function addRole(input: StaffRoleInput): Promise<Result<StaffRole[]>> {
  return run('/staff-roles', 'POST', input);
}

/** A changed role applies to every member who follows it. */
export async function saveRole(id: string, input: StaffRoleInput): Promise<Result<StaffRole[]>> {
  return run(`/staff-roles/${encodeURIComponent(id)}`, 'PUT', input);
}

export async function deleteRole(id: string): Promise<Result<StaffRole[]>> {
  return run(`/staff-roles/${encodeURIComponent(id)}`, 'DELETE');
}

export async function setMemberRole(
  id: string,
  roleId: string | null,
): Promise<Result<StaffMember>> {
  return run(`/staff/${encodeURIComponent(id)}/role`, 'PUT', { roleId });
}

export async function setMemberAccess(id: string, paused: boolean): Promise<Result<StaffMember>> {
  return run(`/staff/${encodeURIComponent(id)}/access`, 'PUT', { paused });
}
