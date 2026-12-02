import {
  type BlogCard,
  DEFAULT_FOOTER,
  DEFAULT_HOME_CONTENT,
  DEFAULT_SEO,
  type FooterContent,
  type HomeContent,
  type PublicBlogPost,
  type PublicFaq,
  type PublicPage,
  type SeoSettings,
} from '@ehans/shared';
import { cacheLife, cacheTag } from 'next/cache';
import { ApiError, apiFetch } from './api-client';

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

/** Content → Blog posts: published articles, newest first. */
export async function getBlogCards(): Promise<BlogCard[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalog', 'blog');
  try {
    return await apiFetch<BlogCard[]>('/blog');
  } catch {
    return [];
  }
}

/** One published article (with approved comments); null when it doesn't exist. */
export async function getBlogPost(slug: string): Promise<PublicBlogPost | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalog', 'blog', `blog:${slug}`);
  try {
    return await apiFetch<PublicBlogPost>(`/blog/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/** Marketing → SEO (defaults when the API is unreachable). */
export async function getSeoSettings(): Promise<SeoSettings> {
  'use cache';
  cacheLife('minutes');
  cacheTag('store-settings', 'seo');
  try {
    return await apiFetch<SeoSettings>('/store/seo');
  } catch {
    return DEFAULT_SEO;
  }
}

/** Content → Home banners / Featured collections (defaults when the API is unreachable). */
export async function getHomeContent(): Promise<HomeContent> {
  'use cache';
  cacheLife('minutes');
  cacheTag('store-settings', 'home-content');
  try {
    return await apiFetch<HomeContent>('/store/home-content');
  } catch {
    return DEFAULT_HOME_CONTENT;
  }
}

/** Content → Footer (defaults when the API is unreachable). */
export async function getFooterContent(): Promise<FooterContent> {
  'use cache';
  cacheLife('minutes');
  cacheTag('store-settings', 'footer');
  try {
    return await apiFetch<FooterContent>('/store/footer');
  } catch {
    return DEFAULT_FOOTER;
  }
}
