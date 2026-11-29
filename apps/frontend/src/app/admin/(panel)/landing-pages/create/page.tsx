import { canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { LandingForm, type ProductChoice } from '@/components/admin/landing-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveLandingPage } from '../actions';

export const metadata: Metadata = { title: 'Create landing page' };

export default async function CreateLandingPage() {
  const [user, products] = await Promise.all([
    getCurrentAdmin(),
    adminApi<ProductChoice[]>('/landing-pages/products'),
  ]);
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Create landing page" />
      <LandingForm
        page={null}
        products={products}
        action={saveLandingPage.bind(null, null)}
        readOnly={readOnly}
      />
    </>
  );
}
