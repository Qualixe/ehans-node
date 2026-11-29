'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { trackPageView } from '@/lib/tracking';

/** The page the pixels last counted (the first one is counted by each pixel's base snippet). */
let lastPath: string | null = null;

/** Page views for client-side navigation; each path change is counted once. */
export function PixelPageViews() {
  const pathname = usePathname();
  useEffect(() => {
    if (lastPath === null) {
      lastPath = pathname;
      return;
    }
    if (pathname === lastPath) return;
    lastPath = pathname;
    trackPageView(pathname);
  }, [pathname]);
  return null;
}
