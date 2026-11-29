import type { Metadata } from 'next';
import { StaffForm } from '@/components/admin/staff-form';
import { PageHeader } from '@/components/admin/ui';
import { getCurrentAdmin } from '@/lib/admin/session';
import { saveStaff } from '../actions';
import { OwnerOnly } from '../owner-only';

export const metadata: Metadata = { title: 'Add staff member' };

export default async function CreateStaffPage() {
  const user = await getCurrentAdmin();
  if (user.role !== 'owner') return <OwnerOnly />;
  return (
    <>
      <PageHeader title="Add staff member" />
      <StaffForm member={null} action={saveStaff.bind(null, null)} />
    </>
  );
}
