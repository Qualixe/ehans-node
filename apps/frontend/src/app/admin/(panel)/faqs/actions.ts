'use server';

import type { FaqCategory, FaqInput } from '@ehans/shared';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/admin/flash';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

export interface FaqFormState {
  errors?: string[];
}

/** Add (id null) or edit a question (Content → FAQs). */
export async function saveFaq(
  id: string | null,
  _prev: FaqFormState,
  form: FormData,
): Promise<FaqFormState> {
  const body: FaqInput = {
    category: String(form.get('category') ?? '') as FaqCategory,
    question: String(form.get('question') ?? '').trim(),
    answer: String(form.get('answer') ?? '').trim(),
    isActive: form.get('isActive') === '1',
  };
  try {
    await adminApi(id ? `/faqs/${id}` : '/faqs', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { errors: errorMessages(error) };
  }
  refreshStorefront();
  await flash(id ? 'Question saved.' : 'Question added.');
  redirect('/admin/faqs');
}

export async function moveFaq(id: string, direction: 'up' | 'down'): Promise<void> {
  try {
    await adminApi(`/faqs/${id}/move`, { method: 'POST', body: JSON.stringify({ direction }) });
    refreshStorefront();
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The question could not be moved.', 'error');
  }
  redirect('/admin/faqs');
}

export async function deleteFaq(id: string): Promise<void> {
  try {
    await adminApi(`/faqs/${id}`, { method: 'DELETE' });
    refreshStorefront();
    await flash('Question deleted.');
  } catch (error) {
    await flash(errorMessages(error)[0] ?? 'The question could not be deleted.', 'error');
  }
  redirect('/admin/faqs');
}
