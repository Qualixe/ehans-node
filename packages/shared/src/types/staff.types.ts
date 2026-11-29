import type { AdminPermissions, AdminRole } from './admin.types.js';

/**
 * Settings → Staff & permissions (owner only) and My account (every admin).
 * Staff sign in at /admin with email + password; what they can open is their permission map.
 */

/** Admin passwords (staff and owner), same rule as the admin:create command. */
export const ADMIN_PASSWORD_MIN = 10;

export interface StaffMember {
  id: string;
  name: string;
  email: string | null;
  role: AdminRole;
  /** The stored map for staff; every section is "manage" for the owner. */
  permissions: AdminPermissions;
  lastLoginAt: string | null;
  /** Signed-in devices right now. */
  activeSessions: number;
  createdAt: string;
}

/** Create (password required) or edit (password empty = keep) a staff member. */
export interface StaffInput {
  name: string;
  email: string;
  password: string | null;
  permissions: AdminPermissions;
}

export interface AdminProfileInput {
  name: string;
  email: string;
}

export interface AdminPasswordInput {
  currentPassword: string;
  newPassword: string;
}
