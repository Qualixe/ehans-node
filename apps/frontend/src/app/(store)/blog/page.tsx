import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { BlogContent } from '@/components/store/pages/blog-content';
import { PageEnhancer } from '@/components/store/pages/page-enhancer';
import { getBlogCards } from '@/lib/content';
import { STORE_DEFAULTS, getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Blog' };

/** Published articles (Content → Blog posts), read at request time. */
async function Content() {
  await connection();
  const [store, posts] = await Promise.all([getStoreSettings(), getBlogCards()]);
  return (
    <>
      <BlogContent posts={posts} storeName={store.name} />
      {/* tabs, search, load more and the newsletter note work on the rendered cards */}
      <PageEnhancer kind="blog" />
    </>
  );
}

export default function BlogPage() {
  return (
    <Suspense fallback={<BlogContent posts={[]} storeName={STORE_DEFAULTS.name} />}>
      <Content />
    </Suspense>
  );
}
