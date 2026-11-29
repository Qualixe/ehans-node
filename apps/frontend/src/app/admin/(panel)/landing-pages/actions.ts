'use server';

import type { AdminLandingPage } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

export interface LandingFormState {
  errors?: string[];
}

/** Create (id null) or edit a landing page. Lists go as JSON, the hero image as a file. */
export async function saveLandingPage(
  id: string | null,
  _prev: LandingFormState,
  form: FormData,
): Promise<LandingFormState> {
  const body = new FormData();
  for (const key of [
    'title',
    'slug',
    'productId',
    'headline',
    'subheadline',
    'bodyHtml',
    'ctaText',
    'metaDescription',
    'highlights',
    'faqs',
  ]) {
    body.set(key, String(form.get(key) ?? ''));
  }
  body.set('isActive', form.get('isActive') === '1' ? '1' : '0');
  if (form.get('removeHeroImage') === '1') body.set('removeHeroImage', '1');
  const image = form.get('heroImage');
  if (image instanceof File && image.size > 0) body.set('heroImage', image, image.name);

  let saved: AdminLandingPage;
  try {
    saved = await adminApi<AdminLandingPage>(id ? `/landing-pages/${id}` : '/landing-pages', {
      method: id ? 'PUT' : 'POST',
      body,
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  refreshStorefront();
  await flash(
    id ? `“${saved.title}” saved.` : `“${saved.title}” created. Its address is /lp/${saved.slug}.`,
  );
  redirect('/admin/landing-pages');
}

export async function deleteLandingPage(id: string): Promise<void> {
  try {
    await adminApi(`/landing-pages/${id}`, { method: 'DELETE' });
    refreshStorefront();
    await flash('Landing page deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The landing page could not be deleted.', 'error');
  }
  redirect('/admin/landing-pages');
}
