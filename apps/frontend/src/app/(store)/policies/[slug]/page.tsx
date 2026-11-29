import type { Metadata } from 'next';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getPages } from '@/lib/content';
import { getStoreSettings } from '@/lib/store-settings';
import { PageEnhancer } from '@/components/store/pages/page-enhancer';
import { PolicyContent } from '@/components/store/pages/policy-content';

// One combined policies page as in the template: every live page from Content → Pages is a
// section (#shipping, #refund, …). Each page also stands alone at /pages/<slug>.
const POLICIES = ['privacy-policy'];

export const metadata: Metadata = { title: 'Policies' };

export function generateStaticParams() {
  return POLICIES.map((slug) => ({ slug }));
}

async function Content({ params }: { params: PageProps<'/policies/[slug]'>['params'] }) {
  const { slug } = await params;
  if (!POLICIES.includes(slug)) notFound();
  await connection(); // request time: the store settings cache is short-lived
  const [store, pages] = await Promise.all([getStoreSettings(), getPages()]);
  return (
    <>
      <PolicyContent store={store} pages={pages} />
      <PageEnhancer kind="policy" />
    </>
  );
}

export default function PolicyPage({ params }: PageProps<'/policies/[slug]'>) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}
