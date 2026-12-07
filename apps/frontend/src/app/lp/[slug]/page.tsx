import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { LandingHtml } from '@/components/landing/landing-html';
import { LandingTemplate } from '@/components/landing/landing-template';
import { getLandingPage } from '@/lib/catalog';
import { getStoreSettings } from '@/lib/store-settings';

export async function generateMetadata({ params }: PageProps<'/lp/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  await connection(); // request time: the landing page cache is short-lived
  const page = await getLandingPage(slug).catch(() => null);
  if (!page) return { title: 'Page not found' };
  const image = page.heroImage ?? page.product.images[0]?.url;
  return {
    title: { absolute: page.title },
    description: page.metaDescription ?? page.subheadline ?? undefined,
    openGraph: { title: page.headline, type: 'website', images: image ? [image] : undefined },
  };
}

async function Landing({ params }: { params: PageProps<'/lp/[slug]'>['params'] }) {
  const { slug } = await params;
  await connection();
  const [page, store] = await Promise.all([getLandingPage(slug), getStoreSettings()]);
  if (!page) notFound();
  // Custom HTML: the admin's own page, its [checkout] shortcode = the order form
  if (page.customHtml) return <LandingHtml page={page} store={store} />;
  return <LandingTemplate page={page} store={store} />;
}

/** A landing page: one product, its offer and the cash-on-delivery order form. */
export default function LandingPage({ params }: PageProps<'/lp/[slug]'>) {
  return (
    <Suspense fallback={null}>
      <Landing params={params} />
    </Suspense>
  );
}
