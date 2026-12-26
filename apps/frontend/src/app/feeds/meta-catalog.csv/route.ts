import { metaCatalogCsv, type CatalogFeedItem } from '@ehans/shared';
import { connection } from 'next/server';
import { apiFetch } from '@/lib/api-client';
import { getServerEnv } from '@/lib/env';

/**
 * Product feed for Meta Commerce Manager: Catalogue → Data sources → "Use a URL" with this
 * address, on an hourly or daily schedule. Every shop-visible product with a picture; ids match
 * the pixel's content_ids. Links point at NEXT_PUBLIC_SITE_URL.
 */
export async function GET(): Promise<Response> {
  await connection();
  let items: CatalogFeedItem[];
  try {
    items = await apiFetch<CatalogFeedItem[]>('/catalog/feed', { cache: 'no-store' });
  } catch {
    // never hand Meta an empty file: it would mark every product as removed
    return new Response('Feed unavailable, try again later\n', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '300' },
    });
  }
  return new Response(metaCatalogCsv(items, getServerEnv().NEXT_PUBLIC_SITE_URL), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'inline; filename="meta-catalog.csv"',
      'Cache-Control': 'public, max-age=600',
    },
  });
}
