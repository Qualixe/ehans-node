import type { StaffMember, StaffRole } from '@ehans/shared';
import type { Metadata } from 'next';
import { RolesScreen } from '@/components/admin/staff/roles-screen';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { OwnerOnly } from '../owner-only';

export const metadata: Metadata = { title: 'Roles & access' };

/** Settings → Roles & access (owner only; client's final demo pageAccess). */
export default async function RolesPage() {
  const user = await getCurrentAdmin();
  if (user.role !== 'owner') return <OwnerOnly />;
  const [roles, staff] = await Promise.all([
    adminApi<StaffRole[]>('/staff-roles'),
    adminApi<StaffMember[]>('/staff'),
  ]);
  return <RolesScreen roles={roles} staff={staff} meId={user.id} />;
}
