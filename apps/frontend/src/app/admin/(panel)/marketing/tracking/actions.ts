'use server';

import type { TrackingSettings } from '@ehans/shared';
import { updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface TrackingFormState {
  errors?: string[];
}

const id = (form: FormData, key: string) => String(form.get(key) ?? '').trim() || null;

/** Marketing → Pixels & tracking. The storefront loads the new pixels on the next visit. */
export async function saveTracking(
  _prev: TrackingFormState,
  form: FormData,
): Promise<TrackingFormState> {
  const body: TrackingSettings = {
    facebookPixelId: id(form, 'facebookPixelId'),
    googleTagId: id(form, 'googleTagId'),
    tiktokPixelId: id(form, 'tiktokPixelId'),
  };
  try {
    await adminApi<TrackingSettings>('/settings/tracking', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  // the storefront reads the pixel IDs through the store settings cache tag
  updateTag('store-settings');
  await flash('Pixels saved. They load on the storefront from the next page visit.');
  redirect('/admin/marketing/tracking');
}
