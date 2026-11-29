import { canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { PageForm } from '@/components/admin/page-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { getCurrentAdmin } from '@/lib/admin/session';
import { savePage } from '../actions';

export const metadata: Metadata = { title: 'Add page' };

export default async function NewPage() {
  const user = await getCurrentAdmin();
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Add page" />
      <PageForm page={null} action={savePage.bind(null, null)} readOnly={readOnly} />
    </>
  );
}
