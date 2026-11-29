'use server';

import type { PageInput } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

export interface PageFormState {
  errors?: string[];
}

/** Add (id null) or edit a page (Content → Pages). */
export async function savePage(
  id: string | null,
  _prev: PageFormState,
  form: FormData,
): Promise<PageFormState> {
  const body: PageInput = {
    title: String(form.get('title') ?? '').trim(),
    slug: String(form.get('slug') ?? '').trim(),
    bodyHtml: String(form.get('bodyHtml') ?? ''),
    metaDescription: String(form.get('metaDescription') ?? '').trim() || null,
    isActive: form.get('isActive') === '1',
  };
  try {
    await adminApi(id ? `/pages/${id}` : '/pages', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  refreshStorefront();
  await flash(id ? 'Page saved.' : `Page added. It is at /pages/${body.slug}.`);
  redirect('/admin/pages');
}

export async function movePage(id: string, direction: 'up' | 'down'): Promise<void> {
  try {
    await adminApi(`/pages/${id}/move`, { method: 'POST', body: JSON.stringify({ direction }) });
    refreshStorefront();
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The page could not be moved.', 'error');
  }
  redirect('/admin/pages');
}

export async function deletePage(id: string): Promise<void> {
  try {
    await adminApi(`/pages/${id}`, { method: 'DELETE' });
    refreshStorefront();
    await flash('Page deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The page could not be deleted.', 'error');
  }
  redirect('/admin/pages');
}
