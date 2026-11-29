'use server';

import type { AdminCoupon, CouponInput, CouponKind } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface CouponFormState {
  errors?: string[];
}

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

/** Empty → null; anything else → a whole number (NaN is left for the API to refuse). */
const optionalInt = (form: FormData, key: string): number | null => {
  const v = text(form, key);
  return v === '' ? null : Number(v);
};

/** <input type="datetime-local"> is Dhaka time (the shop's clock), sent to the API as ISO. */
const dhakaDate = (form: FormData, key: string): string | null => {
  const v = text(form, key);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00+06:00`).toISOString() : null;
};

/** Create (id null) or edit a coupon; the API re-checks the session and the rules. */
export async function saveCoupon(
  id: string | null,
  _prev: CouponFormState,
  form: FormData,
): Promise<CouponFormState> {
  const kind = text(form, 'kind') as CouponKind;
  const body: CouponInput = {
    code: text(form, 'code').toUpperCase(),
    description: text(form, 'description') || null,
    kind,
    value: kind === 'free_shipping' ? 0 : (optionalInt(form, 'value') ?? 0),
    minSubtotal: optionalInt(form, 'minSubtotal') ?? 0,
    maxDiscount: kind === 'percent' ? optionalInt(form, 'maxDiscount') : null,
    usageLimit: optionalInt(form, 'usageLimit'),
    perCustomerLimit: optionalInt(form, 'perCustomerLimit'),
    startsAt: dhakaDate(form, 'startsAt'),
    endsAt: dhakaDate(form, 'endsAt'),
    isActive: form.get('isActive') === '1',
  };
  try {
    await adminApi<AdminCoupon>(id ? `/coupons/${id}` : '/coupons', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  await flash(id ? 'Coupon saved.' : `Coupon ${body.code} created.`);
  redirect('/admin/coupons');
}

const back = (returnTo: string) =>
  returnTo.startsWith('/admin/coupons') ? returnTo : '/admin/coupons';

export async function setCouponActive(
  id: string,
  isActive: boolean,
  returnTo: string,
): Promise<void> {
  try {
    await adminApi(`/coupons/${id}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    await flash(isActive ? 'Coupon switched on.' : 'Coupon switched off.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The coupon could not be updated.', 'error');
  }
  redirect(back(returnTo));
}

export async function deleteCoupon(id: string, returnTo: string): Promise<void> {
  try {
    await adminApi(`/coupons/${id}`, { method: 'DELETE' });
    await flash('Coupon deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The coupon could not be deleted.', 'error');
  }
  redirect(back(returnTo));
}
