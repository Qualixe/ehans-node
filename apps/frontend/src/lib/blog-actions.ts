'use server';

import type { BlogCommentInput } from '@ehans/shared';
import { headers } from 'next/headers';
import { ApiError, apiFetch } from './api-client';

export type CommentResult = { ok: true } | { ok: false; errors: string[] };

/**
 * A reader's comment under an article (shown once staff approve it in Content → Comments). The
 * visitor's IP goes along for the API's spam limit (3 per 10 minutes).
 */
export async function postBlogComment(
  slug: string,
  input: BlogCommentInput,
): Promise<CommentResult> {
  const h = await headers();
  // our proxy (nginx) overwrites X-Forwarded-For with the real visitor, so it can't be faked
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');
  try {
    await apiFetch(`/blog/${encodeURIComponent(slug)}/comments`, {
      method: 'POST',
      body: JSON.stringify(input),
      cache: 'no-store',
      headers: ip ? { 'X-Forwarded-For': ip } : {},
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) {
      const m = error.body?.message ?? error.message;
      return { ok: false, errors: Array.isArray(m) ? m : [m] };
    }
    return { ok: false, errors: ['We could not send your comment. Please try again.'] };
  }
}
