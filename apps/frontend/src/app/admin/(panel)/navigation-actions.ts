'use server';

import type { AdminNavigation } from '@ehans/shared';
import { adminApi } from '@/lib/admin/session';

/**
 * The admin shell's live check (every few seconds while the tab is open): sidebar counts and
 * the bell feed. Read through the server like every admin request (the session cookie never
 * reaches the browser's JavaScript). Null when the API can't be reached this time.
 */
export async function pollNavigation(): Promise<AdminNavigation | null> {
  try {
    return await adminApi<AdminNavigation>('/navigation');
  } catch {
    return null;
  }
}
