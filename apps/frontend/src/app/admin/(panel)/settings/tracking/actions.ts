'use server';

import type { MetaCapiInput, MetaCapiView, TrackingSettings } from '@ehans/shared';
import { updateTag } from 'next/cache';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

/** Settings → Pixels & tracking. The storefront loads the new pixels on the next visit. */
export async function saveTracking(
  body: TrackingSettings,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await adminApi<TrackingSettings>('/settings/tracking', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
  // the storefront reads the pixel IDs through the store settings cache tag
  updateTag('store-settings');
  return { ok: true };
}

/** Marketing → Tracking: Meta Conversions API token (server-side Purchase events). */
export async function saveMetaCapi(
  body: MetaCapiInput,
): Promise<{ ok: true; data: MetaCapiView } | { ok: false; error: string }> {
  try {
    const data = await adminApi<MetaCapiView>('/settings/meta-capi', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') || 'Could not save.' };
  }
}
