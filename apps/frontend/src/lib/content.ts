import type { PublicFaq, PublicPage } from '@ehans/shared';
import { cacheLife, cacheTag } from 'next/cache';
import { apiFetch } from './api-client';

/**
 * Storefront content managed in the admin (Content). Cached like the catalog and tagged
 * "catalog", so the admin's refreshStorefront() shows a change on the next visit.
 */
export async function getFaqs(): Promise<PublicFaq[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalog', 'faqs');
  try {
    return await apiFetch<PublicFaq[]>('/faqs');
  } catch {
    return [];
  }
}

/** Content → Pages: live pages in Policies-page order. */
export async function getPages(): Promise<PublicPage[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalog', 'pages');
  try {
    return await apiFetch<PublicPage[]>('/pages');
  } catch {
    return [];
  }
}
