import type { MetadataRoute } from 'next';
import { getPublicEnv } from '@/lib/env';

/** /robots.txt: shop pages are open; admin, account, cart, checkout and order pages are not. */
export default function robots(): MetadataRoute.Robots {
  const base = getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/account',
        '/cart',
        '/checkout',
        '/orders/',
        '/payments/',
        '/api/',
        '/*?*sort=',
        '/*?*q=',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
