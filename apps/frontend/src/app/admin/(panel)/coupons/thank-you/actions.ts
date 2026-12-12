'use server';

import type { PostOfferSettings } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

/** Marketing → Discounts → Thank-you offer: save on/off, percent, product and packs. */
export async function savePostOffer(
  input: PostOfferSettings,
): Promise<{ ok: true; saved: PostOfferSettings } | { ok: false; error: string }> {
  try {
    const saved = await adminApi<PostOfferSettings>('/post-offer', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return { ok: true, saved };
  } catch (error) {
    return {
      ok: false,
      error: [...new Set(errorMessages(error))].join(' ') || 'Could not save the offer.',
    };
  }
}
