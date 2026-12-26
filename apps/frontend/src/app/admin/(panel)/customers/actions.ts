'use server';

import {
  CUSTOMER_PASSWORD_MIN,
  type LegacyCustomerInput,
  type LegacyImportResult,
} from '@ehans/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { adminApi } from '@/lib/admin/session';

/** glowy CustomerPasswordController: staff set a new password and tell the customer by phone. */
export async function setCustomerPassword(
  userId: string,
  phone: string,
  form: FormData,
): Promise<void> {
  const password = String(form.get('password') ?? '');
  const back = `/admin/customers/${encodeURIComponent(phone)}`;
  if (password.length < CUSTOMER_PASSWORD_MIN) {
    await flash(`The password must be at least ${CUSTOMER_PASSWORD_MIN} characters.`, 'error');
    redirect(back);
  }
  if (password !== String(form.get('password_confirmation') ?? '')) {
    await flash('The two passwords do not match.', 'error');
    redirect(back);
  }
  try {
    await adminApi(`/customers/accounts/${userId}/password`, {
      method: 'PUT',
      body: JSON.stringify({ password }),
    });
    await flash('New password set. The customer has been signed out everywhere.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The password could not be changed.', 'error');
  }
  redirect(back);
}

export type LegacyResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Customers → Import old customers: one batch of numbers read from the old website's CSV. */
export async function importLegacyCustomers(
  rows: LegacyCustomerInput[],
): Promise<LegacyResult<LegacyImportResult>> {
  try {
    const data = await adminApi<LegacyImportResult>('/legacy-customers', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: errorMessages(error).join(' ') || 'The numbers could not be saved.',
    };
  }
}

/** "Remove all": badges go back to this site's orders only. */
export async function clearLegacyCustomers(): Promise<LegacyResult<{ removed: number }>> {
  try {
    const data = await adminApi<{ removed: number }>('/legacy-customers', { method: 'DELETE' });
    revalidatePath('/admin/customers');
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: errorMessages(error).join(' ') || 'The numbers could not be removed.',
    };
  }
}
