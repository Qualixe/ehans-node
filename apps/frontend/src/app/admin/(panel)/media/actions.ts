'use server';

import type {
  MediaFileRow,
  MediaKindFilter,
  MediaPage,
  MediaSizeFilter,
  MediaSort,
  MediaUsageFilter,
} from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

type Result<T> = ({ ok: true } & T) | { ok: false; errors: string[] };

const failed = (error: unknown, fallback: string) => {
  const errors = errorMessages(error);
  return { ok: false as const, errors: errors.length ? errors : [fallback] };
};

/** Content → Files for the product form pickers (needs Products access, not Content). */
export async function pickerMedia(query: {
  kind: MediaKindFilter;
  q?: string;
  page?: number;
  sort?: MediaSort;
  size?: MediaSizeFilter;
  usage?: MediaUsageFilter;
}): Promise<Result<{ data: MediaPage }>> {
  const params = new URLSearchParams({
    kind: query.kind,
    page: String(query.page ?? 1),
    sort: query.sort ?? 'newest',
    size: query.size ?? 'all',
    usage: query.usage ?? 'all',
  });
  if (query.q?.trim()) params.set('q', query.q.trim().slice(0, 80));
  try {
    return { ok: true, data: await adminApi<MediaPage>(`/products/media?${params.toString()}`) };
  } catch (error) {
    return failed(error, 'Files could not be loaded.');
  }
}

/** Uploads to Files: `files` (images and videos). */
export async function uploadMedia(
  form: FormData,
): Promise<Result<{ items: MediaFileRow[]; refused: string[] }>> {
  const body = new FormData();
  for (const file of form.getAll('files')) {
    if (file instanceof File && file.size > 0) body.append('files', file, file.name);
  }
  if (!body.has('files')) return { ok: false, errors: ['Choose at least one file.'] };
  try {
    const r = await adminApi<{ items: MediaFileRow[]; errors: string[] }>('/media', {
      method: 'POST',
      body,
    });
    return { ok: true, items: r.items, refused: r.errors };
  } catch (error) {
    return failed(error, 'The upload failed. Try again.');
  }
}

export async function updateMedia(
  id: string,
  change: { name?: string; alt?: string | null },
): Promise<Result<{ item: MediaFileRow }>> {
  try {
    const item = await adminApi<MediaFileRow>(`/media/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(change),
    });
    return { ok: true, item };
  } catch (error) {
    return failed(error, 'The file could not be saved.');
  }
}

/** Deletes unused files (the API refuses files still in use). */
export async function deleteMedia(ids: string[]): Promise<Result<{ deleted: number }>> {
  try {
    const r = await adminApi<{ deleted: number }>('/media/delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    return { ok: true, deleted: r.deleted };
  } catch (error) {
    return failed(error, 'The files could not be deleted.');
  }
}

/** Shopify "Replace file": the new file takes this one's place everywhere it is used. */
export async function replaceMedia(
  id: string,
  form: FormData,
): Promise<Result<{ item: MediaFileRow }>> {
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return { ok: false, errors: ['Choose a file.'] };
  const body = new FormData();
  body.append('file', file, file.name);
  try {
    const item = await adminApi<MediaFileRow>(`/media/${id}/replace`, { method: 'POST', body });
    // products, banners and posts now show the new file
    refreshStorefront();
    return { ok: true, item };
  } catch (error) {
    return failed(error, 'The file could not be replaced.');
  }
}

/** "Add files" inside the product form picker (needs Products access, not Content). */
export async function pickerUpload(
  form: FormData,
): Promise<Result<{ items: MediaFileRow[]; refused: string[] }>> {
  const body = new FormData();
  for (const file of form.getAll('files')) {
    if (file instanceof File && file.size > 0) body.append('files', file, file.name);
  }
  if (!body.has('files')) return { ok: false, errors: ['Choose at least one file.'] };
  try {
    const r = await adminApi<{ items: MediaFileRow[]; errors: string[] }>('/products/media', {
      method: 'POST',
      body,
    });
    return { ok: true, items: r.items, refused: r.errors };
  } catch (error) {
    return failed(error, 'The upload failed. Try again.');
  }
}
