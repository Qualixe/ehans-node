import { type AdminLandingPage, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { LandingForm, type ProductChoice } from '@/components/admin/landing-form';
import { PageHeader } from '@/components/admin/ui';
import { ApiError } from '@/lib/api-client';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveLandingPage } from '../../actions';

export const metadata: Metadata = { title: 'Edit landing page' };

export default async function EditLandingPage({
  params,
}: PageProps<'/admin/landing-pages/[id]/edit'>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [user, products, page] = await Promise.all([
    getCurrentAdmin(),
    adminApi<ProductChoice[]>('/landing-pages/products'),
    adminApi<AdminLandingPage>(`/landing-pages/${id}`).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
  ]);
  if (!page) notFound();
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title={page.title} description={`/lp/${page.slug}`} />
      <LandingForm
        page={page}
        products={products}
        action={saveLandingPage.bind(null, page.id)}
        readOnly={readOnly}
      />
    </>
  );
}
