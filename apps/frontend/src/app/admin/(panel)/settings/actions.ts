'use server';

import type { StoreSettings, StoreStatus } from '@ehans/shared';
import { updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

export interface SettingsFormState {
  errors?: string[];
}

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
/** Whole taka; blanks become NaN so the API refuses them with its message. */
const int = (form: FormData, key: string) => {
  const v = text(form, key);
  return v === '' ? Number.NaN : Number(v);
};

/** Settings → Store settings. The storefront picks the change up on the next visit. */
export async function saveStoreSettings(
  _prev: SettingsFormState,
  form: FormData,
): Promise<SettingsFormState> {
  const body: StoreSettings = {
    name: text(form, 'name'),
    phone: text(form, 'phone'),
    whatsapp: text(form, 'whatsapp'),
    email: text(form, 'email'),
    address: text(form, 'address'),
    status: (form.get('status') === 'paused' ? 'paused' : 'live') as StoreStatus,
    deliveryInsideDhaka: int(form, 'deliveryInsideDhaka'),
    deliveryOutsideDhaka: int(form, 'deliveryOutsideDhaka'),
    aovTarget: int(form, 'aovTarget'),
  };
  try {
    await adminApi<StoreSettings>('/settings/store', { method: 'PUT', body: JSON.stringify(body) });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  // the storefront and admin forms read the settings through this cache tag
  updateTag('store-settings');
  await flash('Store settings saved.');
  redirect('/admin/settings');
}
