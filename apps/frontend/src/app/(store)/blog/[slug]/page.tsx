import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { BlogDetailsContent } from '@/components/store/pages/blog-details-content';
import { PageEnhancer } from '@/components/store/pages/page-enhancer';
import { getBlogCards, getBlogPost } from '@/lib/content';
import { getStoreSettings } from '@/lib/store-settings';

export async function generateMetadata({ params }: PageProps<'/blog/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  await connection(); // request time: the blog cache is short-lived
  const post = await getBlogPost(slug).catch(() => null);
  if (!post) return { title: 'Article not found' };
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: { title: post.title, images: post.coverImage ? [post.coverImage] : undefined },
  };
}

/** One article (Content → Blog posts) with its approved comments. */
async function Content({ params }: { params: PageProps<'/blog/[slug]'>['params'] }) {
  const { slug } = await params;
  await connection();
  const [store, post, posts] = await Promise.all([
    getStoreSettings(),
    getBlogPost(slug),
    getBlogCards(),
  ]);
  if (!post) notFound();
  return (
    <>
      <BlogDetailsContent post={post} posts={posts} storeName={store.name} />
      {/* reading progress, table of contents and share buttons */}
      <PageEnhancer kind="blog-details" />
    </>
  );
}

export default function BlogPostPage({ params }: PageProps<'/blog/[slug]'>) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}
