import { type FooterContent, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FooterForm } from '@/components/admin/footer-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Footer' };

/** Content → Footer. */
export default async function FooterPage() {
  const [user, footer] = await Promise.all([getCurrentAdmin(), adminApi<FooterContent>('/footer')]);
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Footer"
        description="The text and links at the bottom of every store page."
      />
      <FooterForm initial={footer} readOnly={readOnly} />
    </>
  );
}
