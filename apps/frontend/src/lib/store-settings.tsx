import 'server-only';
import {
  DEFAULT_STORE_SETTINGS,
  DEFAULT_TRACKING,
  type PublicTrackingSettings,
  type PublicStoreSettings,
  publicStoreSettings,
} from '@ehans/shared';
import { cacheLife, cacheTag } from 'next/cache';
import { connection } from 'next/server';
import { type ReactNode, Suspense } from 'react';
import { apiFetch } from './api-client';

export const STORE_DEFAULTS: PublicStoreSettings = publicStoreSettings(DEFAULT_STORE_SETTINGS);

/**
 * Settings → Store settings as the storefront sees them (name, contact details, ordering
 * status, delivery charges). Cached like the catalog; saving the settings expires the tag.
 * Falls back to the launch defaults when the API is unreachable.
 */
export async function getStoreSettings(): Promise<PublicStoreSettings> {
  'use cache';
  cacheLife('minutes');
  cacheTag('store-settings');
  try {
    return { ...STORE_DEFAULTS, ...(await apiFetch<PublicStoreSettings>('/store/settings')) };
  } catch {
    return STORE_DEFAULTS;
  }
}

/** Marketing → Pixels & tracking: the pixel IDs to load (none when the API is unreachable). */
export async function getTrackingSettings(): Promise<PublicTrackingSettings> {
  'use cache';
  cacheLife('minutes');
  cacheTag('store-settings');
  try {
    return {
      ...DEFAULT_TRACKING,
      metaPurchaseDelayed: false,
      ...(await apiFetch<Partial<PublicTrackingSettings>>('/store/tracking')),
    };
  } catch {
    return { ...DEFAULT_TRACKING, metaPurchaseDelayed: false };
  }
}

async function Load({ render }: { render: (store: PublicStoreSettings) => ReactNode }) {
  await connection();
  return render(await getStoreSettings());
}

/**
 * Renders `render(settings)`: the static shell uses the defaults, the request streams in the
 * saved settings (Cache Components: runtime data sits inside Suspense).
 */
export function WithStoreSettings({
  render,
}: {
  render: (store: PublicStoreSettings) => ReactNode;
}) {
  return (
    <Suspense fallback={render(STORE_DEFAULTS)}>
      <Load render={render} />
    </Suspense>
  );
}
