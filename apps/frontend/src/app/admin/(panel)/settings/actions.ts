'use server';

import type { PanelSettings, StoreSettings, StoreStatus } from '@ehans/shared';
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
  const body: Omit<StoreSettings, 'logo' | 'emailLogo' | 'favicon'> = {
    name: text(form, 'name'),
    phone: text(form, 'phone'),
    whatsapp: text(form, 'whatsapp'),
    email: text(form, 'email'),
    address: text(form, 'address'),
    status: (form.get('status') === 'paused' ? 'paused' : 'live') as StoreStatus,
    deliveryInsideDhaka: int(form, 'deliveryInsideDhaka'),
    deliveryOutsideDhaka: int(form, 'deliveryOutsideDhaka'),
    aovTarget: int(form, 'aovTarget'),
    quickBuy: form.get('quickBuy') === 'on',
    buyNowButton: form.get('buyNowButton') === 'on',
    bumpNote: text(form, 'bumpNote'),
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

/** Settings → Branding: upload or reset the logo and the browser-tab icon. */
export async function saveBranding(
  _prev: SettingsFormState,
  form: FormData,
): Promise<SettingsFormState> {
  const body = new FormData();
  for (const key of ['logo', 'favicon'] as const) {
    const file = form.get(key);
    if (file instanceof File && file.size > 0) body.set(key, file, file.name);
  }
  // the PNG copy the browser drew of an SVG / WebP logo, for emails
  const emailLogo = form.get('emailLogo');
  if (body.has('logo') && emailLogo instanceof File && emailLogo.size > 0) {
    body.set('emailLogo', emailLogo, emailLogo.name);
  }
  if (form.get('resetLogo') === '1' && !body.has('logo')) body.set('resetLogo', '1');
  if (form.get('resetFavicon') === '1' && !body.has('favicon')) body.set('resetFavicon', '1');
  if ([...body.keys()].length === 0) return { errors: ['Choose a new logo or icon first.'] };
  try {
    await adminApi<StoreSettings>('/settings/branding', { method: 'PUT', body });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  updateTag('store-settings');
  await flash('Branding saved. Browsers may keep showing the old tab icon for a few minutes.');
  redirect('/admin/settings/branding');
}

/** Settings → Payments & quick notes (order panel): advance number, WhatsApp message, notes. */
export async function savePanelSettings(
  body: PanelSettings,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await adminApi<PanelSettings>('/settings/panel', { method: 'PUT', body: JSON.stringify(body) });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
}
