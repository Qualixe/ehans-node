import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { FaqContent } from '@/components/store/pages/faq-content';
import { PageEnhancer } from '@/components/store/pages/page-enhancer';
import { getFaqs } from '@/lib/content';
import { STORE_DEFAULTS, getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'FAQ' };

/** The questions (Content → FAQs) and the store's contact details, read at request time. */
async function Content() {
  await connection();
  const [store, faqs] = await Promise.all([getStoreSettings(), getFaqs()]);
  return (
    <>
      <FaqContent store={store} faqs={faqs} />
      {/* tabs, counts and search work on the rendered questions */}
      <PageEnhancer kind="faq" />
    </>
  );
}

export default function FaqPage() {
  return (
    <Suspense fallback={<FaqContent store={STORE_DEFAULTS} faqs={[]} />}>
      <Content />
    </Suspense>
  );
}
