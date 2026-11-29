import type { Metadata } from 'next';
import { FaqContent } from '@/components/store/pages/faq-content';
import { WithStoreSettings } from '@/lib/store-settings';
import { PageEnhancer } from '@/components/store/pages/page-enhancer';

export const metadata: Metadata = { title: 'FAQ' };

export default function FaqPage() {
  return (
    <>
      <WithStoreSettings render={(store) => <FaqContent store={store} />} />
      <PageEnhancer kind="faq" />
    </>
  );
}
