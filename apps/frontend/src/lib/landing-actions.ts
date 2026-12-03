'use server';

import { apiFetch } from './api-client';

/** One landing page view (the page sends it once per browser session). */
export async function countLandingView(slug: string): Promise<void> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return;
  try {
    await apiFetch(`/landing/${slug}/view`, { method: 'POST', cache: 'no-store' });
  } catch {
    // a missed view is not worth an error on the shopper's screen
  }
}
