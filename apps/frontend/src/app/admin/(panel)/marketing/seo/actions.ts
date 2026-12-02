'use server';

import type { SeoSettings } from '@ehans/shared';
import { updateTag } from 'next/cache';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

/** Marketing → SEO. The storefront and the redirects pick it up within a minute. */
export async function saveSeo(
  body: SeoSettings,
): Promise<{ ok: true; data: SeoSettings } | { ok: false; error: string }> {
  try {
    const data = await adminApi<SeoSettings>('/settings/seo', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    updateTag('seo');
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') || 'Could not save.' };
  }
}
