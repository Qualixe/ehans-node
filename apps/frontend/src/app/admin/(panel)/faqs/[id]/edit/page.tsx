import { type AdminFaq, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FaqForm } from '@/components/admin/faq-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveFaq } from '../../actions';

export const metadata: Metadata = { title: 'Edit question' };

export default async function EditFaqPage({ params }: PageProps<'/admin/faqs/[id]/edit'>) {
  const { id } = await params;
  const [user, faqs] = await Promise.all([getCurrentAdmin(), adminApi<AdminFaq[]>('/faqs')]);
  const faq = faqs.find((f) => f.id === id);
  if (!faq) notFound();
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Edit question" />
      <FaqForm faq={faq} action={saveFaq.bind(null, faq.id)} readOnly={readOnly} />
    </>
  );
}
