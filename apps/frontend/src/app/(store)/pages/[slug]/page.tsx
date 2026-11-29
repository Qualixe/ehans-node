import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { PolicyContent } from '@/components/store/pages/policy-content';
import { getPages } from '@/lib/content';
import { getStoreSettings } from '@/lib/store-settings';

export async function generateMetadata({ params }: PageProps<'/pages/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  await connection(); // request time: the pages cache is short-lived
  const page = (await getPages()).find((p) => p.slug === slug);
  return page
    ? { title: page.title, description: page.metaDescription ?? undefined }
    : { title: 'Page not found' };
}

/** One page from Content → Pages on its own (the Policies page shows them all as sections). */
async function Content({ params }: { params: PageProps<'/pages/[slug]'>['params'] }) {
  const { slug } = await params;
  await connection();
  const [store, pages] = await Promise.all([getStoreSettings(), getPages()]);
  if (!pages.some((p) => p.slug === slug)) notFound();
  return <PolicyContent store={store} pages={pages} current={slug} />;
}

export default function StandalonePage({ params }: PageProps<'/pages/[slug]'>) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}
