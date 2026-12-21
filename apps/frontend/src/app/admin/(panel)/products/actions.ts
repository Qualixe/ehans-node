'use server';

import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

export async function deleteProduct(id: string, returnTo: string): Promise<void> {
  try {
    const { name } = await adminApi<{ name: string }>(`/products/${id}`, { method: 'DELETE' });
    refreshStorefront();
    await flash(`“${name}” deleted.`);
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The product could not be deleted.', 'error');
  }
  redirect(returnTo.startsWith('/admin/products') ? returnTo : '/admin/products');
}

/** Shopify's "Duplicate": a Draft copy (stock 0), then its edit page. */
export async function duplicateProduct(id: string): Promise<void> {
  let copyId: string;
  try {
    ({ id: copyId } = await adminApi<{ id: string }>(`/products/${id}/duplicate`, {
      method: 'POST',
    }));
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The product could not be duplicated.', 'error');
    redirect(`/admin/products/${id}/edit`);
  }
  await flash('Copy made. It is a Draft with stock 0: check it, then make it Active.');
  redirect(`/admin/products/${copyId}/edit`);
}
