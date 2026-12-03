import { type AdminBlogPost, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BlogForm } from '@/components/admin/blog-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import type { LandingProductChoice as ProductChoice } from '@ehans/shared';
import { PageHeader } from '@/components/admin/ui';
import { ApiError } from '@/lib/api-client';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveBlogPost } from '../../actions';

export const metadata: Metadata = { title: 'Edit article' };

export default async function EditBlogPostPage({ params }: PageProps<'/admin/blog/[id]/edit'>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [user, products, post] = await Promise.all([
    getCurrentAdmin(),
    adminApi<ProductChoice[]>('/blog-posts/products'),
    adminApi<AdminBlogPost>(`/blog-posts/${id}`).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
  ]);
  if (!post) notFound();
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title={post.title} description={`/blog/${post.slug}`} />
      <BlogForm
        post={post}
        products={products}
        action={saveBlogPost.bind(null, post.id)}
        readOnly={readOnly}
      />
    </>
  );
}
