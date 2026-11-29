'use server';

import type { AdminBlogPost } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

export interface BlogFormState {
  errors?: string[];
}

/** Create (id null) or edit an article. Lists go as JSON, the cover as a file. */
export async function saveBlogPost(
  id: string | null,
  _prev: BlogFormState,
  form: FormData,
): Promise<BlogFormState> {
  const body = new FormData();
  for (const key of [
    'title',
    'slug',
    'category',
    'excerpt',
    'bodyHtml',
    'highlights',
    'productId',
  ]) {
    body.set(key, String(form.get(key) ?? ''));
  }
  body.set('isFeatured', form.get('isFeatured') === '1' ? '1' : '0');
  body.set('published', form.get('published') === '1' ? '1' : '0');
  if (form.get('removeCover') === '1') body.set('removeCover', '1');
  const image = form.get('coverImage');
  if (image instanceof File && image.size > 0) body.set('coverImage', image, image.name);

  let saved: AdminBlogPost;
  try {
    saved = await adminApi<AdminBlogPost>(id ? `/blog-posts/${id}` : '/blog-posts', {
      method: id ? 'PUT' : 'POST',
      body,
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  refreshStorefront();
  await flash(
    saved.published
      ? `“${saved.title}” is live at /blog/${saved.slug}.`
      : `“${saved.title}” saved as a draft.`,
  );
  redirect('/admin/blog');
}

export async function deleteBlogPost(id: string): Promise<void> {
  try {
    await adminApi(`/blog-posts/${id}`, { method: 'DELETE' });
    refreshStorefront();
    await flash('Article deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The article could not be deleted.', 'error');
  }
  redirect('/admin/blog');
}

const backToComments = (returnTo: string) =>
  returnTo.startsWith('/admin/comments') ? returnTo : '/admin/comments';

export async function setCommentApproved(id: string, approved: boolean, returnTo: string) {
  try {
    await adminApi(`/blog-comments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ approved }),
    });
    refreshStorefront();
    await flash(approved ? 'Comment approved and shown.' : 'Comment hidden.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The comment could not be updated.', 'error');
  }
  redirect(backToComments(returnTo));
}

export async function deleteComment(id: string, returnTo: string): Promise<void> {
  try {
    await adminApi(`/blog-comments/${id}`, { method: 'DELETE' });
    refreshStorefront();
    await flash('Comment deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The comment could not be deleted.', 'error');
  }
  redirect(backToComments(returnTo));
}
