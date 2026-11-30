import { canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { BlogForm } from '@/components/admin/blog-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import type { LandingProductChoice as ProductChoice } from '@ehans/shared';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveBlogPost } from '../actions';

export const metadata: Metadata = { title: 'Write article' };

export default async function NewBlogPostPage() {
  const [user, products] = await Promise.all([
    getCurrentAdmin(),
    adminApi<ProductChoice[]>('/blog-posts/products'),
  ]);
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Write article" />
      <BlogForm
        post={null}
        products={products}
        action={saveBlogPost.bind(null, null)}
        readOnly={readOnly}
      />
    </>
  );
}
