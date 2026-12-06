'use server';

import type { ProductReviewsPage, ReviewInput, ReviewSort } from '@ehans/shared';
import { headers } from 'next/headers';
import { ApiError, apiFetch } from './api-client';

export type ReviewResult = { ok: true } | { ok: false; errors: string[] };

/** Another page or sort order of a product's approved reviews (product page "Show more"). */
export async function loadReviews(
  slug: string,
  sort: ReviewSort,
  page: number,
): Promise<ProductReviewsPage | null> {
  const q = new URLSearchParams({ sort, page: String(Math.max(1, Math.floor(page) || 1)) });
  try {
    return await apiFetch<ProductReviewsPage>(
      `/catalog/products/${encodeURIComponent(slug)}/reviews?${q.toString()}`,
      { cache: 'no-store' },
    );
  } catch {
    return null;
  }
}

/**
 * The "Write a review" popup: saved as pending for staff (Products → Reviews). The visitor's IP
 * goes along so the API's spam limit (3 per 10 minutes) counts the visitor, not this server.
 */
export async function submitReview(slug: string, input: ReviewInput): Promise<ReviewResult> {
  const h = await headers();
  // our proxy (nginx) overwrites X-Forwarded-For with the real visitor, so it can't be faked
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');
  try {
    await apiFetch(`/catalog/products/${encodeURIComponent(slug)}/reviews`, {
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
    return { ok: false, errors: ['We could not send your review. Please try again.'] };
  }
}
