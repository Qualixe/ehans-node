'use server';

import type { StockAdjustment } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

/** Add to, remove from or set one stock line; the API re-checks the permission. */
export async function adjustStock(
  line: { kind: 'variant' | 'product'; id: string },
  change: StockAdjustment,
): Promise<{ ok: true; name: string; stock: number } | { ok: false; error: string }> {
  try {
    const result = await adminApi<{ name: string; stock: number }>(
      `/inventory/${line.kind === 'product' ? 'product' : 'variant'}/${encodeURIComponent(line.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ mode: change.mode, quantity: change.quantity }),
      },
    );
    refreshStorefront();
    return { ok: true, ...result };
  } catch (error) {
    const message = errorMessages(error)[0] ?? 'The stock could not be updated.';
    return {
      ok: false,
      error: /quantity/i.test(message)
        ? 'The quantity must be a whole number from 0 to 1,000,000.'
        : message,
    };
  }
}
