'use server';

import type { FooterContent, HomeContent, StoreMenu } from '@ehans/shared';
import { updateTag } from 'next/cache';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

export type SaveResult = { ok: true } | { ok: false; errors: string[] };

/** A slide / banner image, stored now and used once the page is saved. */
export async function uploadContentImage(
  form: FormData,
): Promise<{ path: string } | { errors: string[] }> {
  const file = form.get('image');
  if (!(file instanceof File) || file.size === 0) return { errors: ['Choose an image.'] };
  const body = new FormData();
  body.set('image', file, file.name);
  try {
    return await adminApi<{ path: string }>('/content-images', { method: 'POST', body });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
}

/** Content → Home banners / Featured collections. */
export async function saveHomeContent(value: HomeContent): Promise<SaveResult> {
  try {
    await adminApi('/home-content', { method: 'PUT', body: JSON.stringify(value) });
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
  // hero and banners are read with the store settings; the featured grid with the catalog
  updateTag('store-settings');
  refreshStorefront();
  return { ok: true };
}

/** Content → Footer. */
export async function saveFooter(value: FooterContent): Promise<SaveResult> {
  try {
    await adminApi('/footer', { method: 'PUT', body: JSON.stringify(value) });
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
  updateTag('store-settings');
  return { ok: true };
}

/** Content → Menu: header links, "All Categories" and the search box texts. */
export async function saveStoreMenu(value: StoreMenu): Promise<SaveResult> {
  try {
    await adminApi('/store-menu', { method: 'PUT', body: JSON.stringify(value) });
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
  updateTag('store-settings');
  return { ok: true };
}
