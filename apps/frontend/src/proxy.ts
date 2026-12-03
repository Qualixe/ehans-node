import { NextResponse, type NextRequest } from 'next/server';
import type { SeoSettings } from '@ehans/shared';
import { apiFetch } from '@/lib/api-client';

/** Marketing → SEO redirects (old link → new link), read at most once a minute. */
let cache: { at: number; map: Map<string, string> } | null = null;
const TTL_MS = 60_000;

async function redirects(): Promise<Map<string, string>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.map;
  try {
    const seo = await apiFetch<SeoSettings>('/store/seo');
    const map = new Map(
      seo.redirects.map((r) => [r.from.replace(/\/+$/, '').toLowerCase() || '/', r.to] as const),
    );
    cache = { at: Date.now(), map };
  } catch {
    // API down: keep the last list (or none) and try again on the next request
    cache = { at: Date.now(), map: cache?.map ?? new Map() };
  }
  return cache.map;
}

/** a file (style sheet, image, font…) rather than a page */
const FILE = /\.[a-z0-9]+$/i;

export async function proxy(request: NextRequest) {
  if (FILE.test(request.nextUrl.pathname)) return NextResponse.next();
  const map = await redirects();
  if (!map.size) return NextResponse.next();
  const path = request.nextUrl.pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const to = map.get(path);
  if (!to) return NextResponse.next();
  return NextResponse.redirect(new URL(to, request.url), 301);
}

export const config = {
  // storefront pages only: not the admin, the API proxy, uploads, assets or Next's own files
  matcher: [
    '/((?!admin|api|_next|uploads|brand|assets|payments|sitemap.xml|robots.txt|favicon.ico).*)',
  ],
};
