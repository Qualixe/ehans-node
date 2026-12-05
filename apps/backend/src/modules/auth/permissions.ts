import {
  ADMIN_SECTIONS,
  type AccessLevel,
  type AdminPermissions,
  type AdminSection,
  type AdminUser,
} from '@ehans/shared';

/** Fields of the `users` row the permission rules need. */
export interface UserAccessRow {
  id: string;
  name: string;
  email: string | null;
  isAdmin: boolean;
  role: 'OWNER' | 'STAFF' | null;
  permissions: unknown;
  /** profile photo path (My account) */
  avatar?: string | null;
  /** set when two-step login is on (null = off or not confirmed yet) */
  totpEnabledAt?: Date | null;
}

const isSection = (value: unknown): value is AdminSection =>
  typeof value === 'string' && (ADMIN_SECTIONS as readonly string[]).includes(value);

/**
 * Effective { section: level } map, as glowy's User::permissionMap():
 * the owner manages everything; staff get their stored map (an older plain list of
 * sections means full access to those); non-admins get nothing.
 */
export function effectivePermissions(user: UserAccessRow): AdminPermissions {
  if (!user.isAdmin || !user.role) return {};
  if (user.role === 'OWNER') {
    return Object.fromEntries(ADMIN_SECTIONS.map((s) => [s, 'manage' as const]));
  }
  const stored = user.permissions;
  const map: AdminPermissions = {};
  if (Array.isArray(stored)) {
    for (const s of stored) if (isSection(s)) map[s] = 'manage';
  } else if (stored && typeof stored === 'object') {
    for (const [s, level] of Object.entries(stored)) {
      if (isSection(s) && (level === 'view' || level === 'manage')) map[s] = level as AccessLevel;
    }
  }
  return map;
}

/** `twoFactorStaff`: Fraud & security requires two-step login for staff. */
export function toAdminUser(user: UserAccessRow, twoFactorStaff = false): AdminUser {
  const twoFactorEnabled = !!user.totpEnabledAt;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar ?? null,
    role: user.role === 'OWNER' ? 'owner' : 'staff',
    permissions: effectivePermissions(user),
    twoFactorEnabled,
    twoFactorSetupNeeded: twoFactorStaff && user.role === 'STAFF' && !twoFactorEnabled,
  };
}
