import type { StaffMember } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StaffForm } from '@/components/admin/staff-form';
import { PageHeader } from '@/components/admin/ui';
import { ApiError } from '@/lib/api-client';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveStaff } from '../../actions';
import { OwnerOnly } from '../../owner-only';

export const metadata: Metadata = { title: 'Edit staff member' };

export default async function EditStaffPage({ params }: PageProps<'/admin/staff/[id]/edit'>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await getCurrentAdmin();
  if (user.role !== 'owner') return <OwnerOnly />;
  const member = await adminApi<StaffMember>(`/staff/${id}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
  // the owner changes their own details under My account
  if (!member || member.role === 'owner') notFound();
  return (
    <>
      <PageHeader title={member.name} description={member.email ?? undefined} />
      <StaffForm member={member} action={saveStaff.bind(null, member.id)} />
    </>
  );
}
