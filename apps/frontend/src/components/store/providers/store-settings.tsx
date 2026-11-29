'use client';

import {
  DEFAULT_STORE_SETTINGS,
  type PublicStoreSettings,
  publicStoreSettings,
} from '@ehans/shared';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Store settings for client components deep in the storefront (call / WhatsApp buttons,
 * delivery charges in the district picker). Starts with the launch defaults; the layout's
 * <StoreSettingsSync> swaps in the saved settings once they stream in.
 */
const DEFAULTS: PublicStoreSettings = publicStoreSettings(DEFAULT_STORE_SETTINGS);
let current = DEFAULTS;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useStoreSettings(): PublicStoreSettings {
  return useSyncExternalStore(
    subscribe,
    () => current,
    // what the server rendered: hydration starts from it, then React re-renders with `current`
    // (returning `current` here would let a component hydrating after the sync keep stale HTML)
    () => DEFAULTS,
  );
}

/** Rendered by the store layout with the saved settings. */
export function StoreSettingsSync({ value }: { value: PublicStoreSettings }) {
  useEffect(() => {
    if (JSON.stringify(value) === JSON.stringify(current)) return;
    current = value;
    for (const fn of listeners) fn();
  }, [value]);
  return null;
}
