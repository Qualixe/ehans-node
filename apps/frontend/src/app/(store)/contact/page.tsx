import type { Metadata } from 'next';
import { ContactContent } from '@/components/store/pages/contact-content';
import { WithStoreSettings } from '@/lib/store-settings';
import { PageEnhancer } from '@/components/store/pages/page-enhancer';

export const metadata: Metadata = { title: 'Contact Us' };

export default function ContactPage() {
  return (
    <>
      <WithStoreSettings render={(store) => <ContactContent store={store} />} />
      <PageEnhancer kind="contact" />
    </>
  );
}
