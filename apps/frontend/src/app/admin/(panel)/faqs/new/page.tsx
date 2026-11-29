import { canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { FaqForm } from '@/components/admin/faq-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { getCurrentAdmin } from '@/lib/admin/session';
import { saveFaq } from '../actions';

export const metadata: Metadata = { title: 'Add question' };

export default async function NewFaqPage() {
  const user = await getCurrentAdmin();
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Add question" />
      <FaqForm faq={null} action={saveFaq.bind(null, null)} readOnly={readOnly} />
    </>
  );
}
