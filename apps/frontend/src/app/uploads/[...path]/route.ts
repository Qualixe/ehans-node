import { getApiBaseUrl } from '@/lib/env';

/**
 * Admin image uploads (/uploads/<folder>/<file>), stored by the API and served from it.
 * Proxied here so the storefront and admin use one same-origin path in every setup
 * (dev, the laptop's nginx, a VPS behind host Nginx).
 */
export async function GET(request: Request, ctx: RouteContext<'/uploads/[...path]'>) {
  const { path } = await ctx.params;
  if (!path.length || path.some((part) => !/^[\w.-]+$/.test(part) || part.startsWith('.'))) {
    return new Response('Not found', { status: 404 });
  }
  const upstream = await fetch(`${getApiBaseUrl().replace(/\/$/, '')}/uploads/${path.join('/')}`, {
    cache: 'no-store',
    // product videos: browsers ask for byte ranges to start and seek
    headers: request.headers.get('range') ? { Range: request.headers.get('range')! } : {},
  });
  if (!upstream.ok || !upstream.body) return new Response('Not found', { status: 404 });
  const type = upstream.headers.get('content-type') ?? 'application/octet-stream';
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  // SVG logos (checked for scripts on upload): sandboxed so nothing can run if opened directly
  if (type.startsWith('image/svg') || path.at(-1)!.toLowerCase().endsWith('.svg')) {
    headers['Content-Security-Policy'] =
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
  }
  for (const name of ['content-length', 'content-range', 'accept-ranges']) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
