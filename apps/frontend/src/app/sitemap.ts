import type { BlogCard, CategoryNode, ProductListResponse, PublicPage } from '@ehans/shared';
import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { apiFetch } from '@/lib/api-client';
import { getPublicEnv } from '@/lib/env';

const PAGE_SIZE = 100;
const MAX_PAGES = 50;

/** null when the API can't be read (that part is left out rather than guessed). */
async function read<T>(path: string): Promise<T | null> {
  try {
    return await apiFetch<T>(path);
  } catch {
    return null;
  }
}

async function productSlugs(): Promise<string[]> {
  const slugs: string[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await read<ProductListResponse>(
      `/catalog/products?page=${page}&pageSize=${PAGE_SIZE}`,
    );
    if (!r) break;
    slugs.push(...r.items.map((p) => p.slug));
    if (page >= r.totalPages) break;
  }
  return slugs;
}

/**
 * /sitemap.xml: the storefront pages, every live product, collection, blog post and page,
 * read from the API on each request (the API is not reachable while the image is built).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  const url = (path: string) => `${base}${path}`;

  const [products, categories, posts, pages] = await Promise.all([
    productSlugs(),
    read<CategoryNode[]>('/catalog/categories'),
    read<BlogCard[]>('/blog'),
    read<PublicPage[]>('/pages'),
  ]);

  const collectionSlugs = new Set<string>();
  for (const c of categories ?? []) {
    collectionSlugs.add(c.slug);
    for (const child of c.children) collectionSlugs.add(child.slug);
  }

  const entries: MetadataRoute.Sitemap = [
    { url: url('/'), changeFrequency: 'daily', priority: 1 },
    { url: url('/collections'), changeFrequency: 'daily', priority: 0.8 },
    ...[...collectionSlugs].map((slug) => ({
      url: url(`/collections/${encodeURIComponent(slug)}`),
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
    ...[...new Set(products)].map((slug) => ({
      url: url(`/products/${encodeURIComponent(slug)}`),
      changeFrequency: 'weekly' as const,
      priority: 0.9,
    })),
    { url: url('/blog'), changeFrequency: 'weekly', priority: 0.5 },
    ...(posts ?? []).map((p) => ({
      url: url(`/blog/${encodeURIComponent(p.slug)}`),
      lastModified: p.publishedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
    { url: url('/about'), changeFrequency: 'monthly', priority: 0.4 },
    { url: url('/contact'), changeFrequency: 'monthly', priority: 0.4 },
    { url: url('/faq'), changeFrequency: 'monthly', priority: 0.4 },
    { url: url('/policies/privacy-policy'), changeFrequency: 'monthly', priority: 0.3 },
    ...(pages ?? []).map((p) => ({
      url: url(`/pages/${encodeURIComponent(p.slug)}`),
      lastModified: p.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.3,
    })),
  ];
  return entries;
}
