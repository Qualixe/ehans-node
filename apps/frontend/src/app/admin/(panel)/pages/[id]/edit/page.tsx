import { type AdminContentPage, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageForm } from '@/components/admin/page-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { savePage } from '../../actions';

export const metadata: Metadata = { title: 'Edit page' };

export default async function EditPage({ params }: PageProps<'/admin/pages/[id]/edit'>) {
  const { id } = await params;
  const [user, pages] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminContentPage[]>('/pages'),
  ]);
  const page = pages.find((p) => p.id === id);
  if (!page) notFound();
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title={page.title} description={`/pages/${page.slug}`} />
      <PageForm page={page} action={savePage.bind(null, page.id)} readOnly={readOnly} />
    </>
  );
}
