'use server';

import type { AdminCrossSellItem, AdminPage, AdminProductRow } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

/** A product in the "Add products" window (the cross-sell item plus what the list shows). */
export interface PickerProduct extends AdminCrossSellItem {
  isDraft?: boolean;
  stock?: number;
  variantCount?: number;
}

export interface ProductFormState {
  errors?: string[];
}

/**
 * Create (id null) or update a product: `data` (the form as JSON) and `images` (new files) go
 * straight to the API, which validates everything again.
 */
export async function saveProduct(
  id: string | null,
  _prev: ProductFormState,
  form: FormData,
): Promise<ProductFormState> {
  const body = new FormData();
  body.set('data', String(form.get('data') ?? ''));
  for (const file of form.getAll('images')) {
    if (file instanceof File && file.size > 0) body.append('images', file, file.name);
  }
  let savedId: string;
  try {
    ({ id: savedId } = await adminApi<{ id: string }>(id ? `/products/${id}` : '/products', {
      method: id ? 'PUT' : 'POST',
      body,
    }));
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  refreshStorefront();
  await flash(id ? 'Product saved.' : 'Product created.');
  redirect(`/admin/products/${savedId}/edit`);
}

/**
 * Products for the pickers' "Add products" window: a search (name, SKU or brand) or, with no
 * search, every product; 20 per page (`page` from 1). Also gives stock and draft for the list.
 */
export async function findCrossSellProducts(q: string, page = 1): Promise<PickerProduct[]> {
  const term = q.trim().slice(0, 100);
  const params = new URLSearchParams();
  if (term) params.set('q', term);
  if (page > 1) params.set('page', String(Math.min(500, Math.floor(page))));
  const found = await adminApi<AdminPage<AdminProductRow>>(`/products?${params}`);
  return found.items.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    image: p.image,
    isActive: p.isActive,
    isDraft: p.isDraft,
    stock: p.stock,
    variantCount: p.variantCount,
  }));
}

/** Uploads one product video (MP4/WebM, 40 MB); the form keeps the returned path until saved. */
export async function uploadProductVideo(
  form: FormData,
): Promise<{ ok: true; path: string } | { ok: false; errors: string[] }> {
  const file = form.get('video');
  if (!(file instanceof File) || !file.size) return { ok: false, errors: ['Choose a video file.'] };
  const body = new FormData();
  body.append('video', file, file.name);
  try {
    const { path } = await adminApi<{ path: string }>('/products/videos', { method: 'POST', body });
    return { ok: true, path };
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
}

/** Uploads a product video's cover: a picture, or a frame taken from the video (JPG/PNG/WebP). */
export async function uploadProductVideoPoster(
  form: FormData,
): Promise<{ ok: true; path: string } | { ok: false; errors: string[] }> {
  const file = form.get('image');
  if (!(file instanceof File) || !file.size) return { ok: false, errors: ['Choose a picture.'] };
  const body = new FormData();
  body.append('image', file, file.name);
  try {
    const { path } = await adminApi<{ path: string }>('/products/video-posters', {
      method: 'POST',
      body,
    });
    return { ok: true, path };
  } catch (error) {
    return { ok: false, errors: errorMessages(error) };
  }
}
