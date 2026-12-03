'use server';

import type { DeliveryOfferInput } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

type Result = { ok: true } | { ok: false; error: string };
const run = async (fn: () => Promise<unknown>, fallback: string): Promise<Result> => {
  try {
    await fn();
    refreshStorefront();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: [...new Set(errorMessages(error))].join(' ') || fallback };
  }
};

export async function saveDeliveryOffer(id: string | null, input: DeliveryOfferInput) {
  return run(
    () =>
      adminApi(id ? `/delivery-offers/${id}` : '/delivery-offers', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(input),
      }),
    'Could not save the offer.',
  );
}

export async function setDeliveryOfferActive(id: string, isActive: boolean) {
  return run(
    () =>
      adminApi(`/delivery-offers/${id}/active`, {
        method: 'PUT',
        body: JSON.stringify({ isActive }),
      }),
    'Could not change the offer.',
  );
}

export async function deleteDeliveryOffer(id: string) {
  return run(
    () => adminApi(`/delivery-offers/${id}`, { method: 'DELETE' }),
    'Could not delete the offer.',
  );
}
