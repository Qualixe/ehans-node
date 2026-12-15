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
  /** Roles & access: the role this member follows (null = custom permissions). */
  staffRole: { id: string; name: string } | null;
  /** Roles & access "Access" switch off: can't sign in. */
  accessPaused: boolean;
  /** two-step login (authenticator app) is on */
  twoFactorEnabled: boolean;
  /** profile photo (My account); null = the cartoon face */
  avatar: string | null;
  /** invited but hasn't set a password yet (can't sign in) */
  invitePending: boolean;
  /** when the invite link stops working */
  inviteExpiresAt: string | null;
}

/** How long a staff invite link works. */
export const STAFF_INVITE_HOURS = 48;

/** Add staff / Resend invite: the "set your password" email went out, or the link to share by hand. */
export interface StaffInviteResult {
  member: StaffMember;
  emailed: boolean;
  /** why the email couldn't be sent */
  error: string | null;
  /** only when not emailed: the owner copies it to the new member (works once) */
  link: string | null;
}

/** The invite page (/admin/invite/<token>): who it is for. */
export interface StaffInviteInfo {
  name: string;
  email: string;
}

/** Add (invite: password ignored, they set it from the email) or edit (password empty = keep) a staff member. */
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

// ---------------------------------------------------------------- roles & access

/** Settings → Roles & access: a named set of section permissions (client's final demo pageAccess). */
export interface StaffRole {
  id: string;
  name: string;
  permissions: AdminPermissions;
  /** staff members following this role */
  members: number;
}

export interface StaffRoleInput {
  name: string;
  permissions: AdminPermissions;
}

/** The roles created the first time Roles & access is opened (the owner can change them all). */
export const DEFAULT_STAFF_ROLES: StaffRoleInput[] = [
  {
    name: 'Manager',
    permissions: {
      analytics: 'manage',
      orders: 'manage',
      pos: 'manage',
      products: 'manage',
      inventory: 'manage',
      customers: 'manage',
      content: 'manage',
      marketing: 'manage',
      shipping: 'manage',
      accounts: 'manage',
    },
  },
  {
    name: 'Order agent',
    permissions: {
      orders: 'manage',
      pos: 'manage',
      customers: 'view',
      products: 'view',
      inventory: 'view',
    },
  },
  { name: 'Night agent', permissions: { orders: 'manage', pos: 'manage' } },
  {
    name: 'Accountant',
    permissions: { accounts: 'manage', analytics: 'view', orders: 'view' },
  },
];
