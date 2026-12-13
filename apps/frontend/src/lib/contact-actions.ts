'use server';

import type { ContactMessageInput } from '@ehans/shared';
import { headers } from 'next/headers';
import { ApiError, apiFetch } from './api-client';

export type ContactResult = { ok: true } | { ok: false; errors: string[] };

/**
 * The contact page form: saved for the team (admin Inbox → Contact form). The visitor's IP goes
 * along so the API's spam limit (5 per 10 minutes) counts the visitor, not this server.
 */
export async function sendContactMessage(input: ContactMessageInput): Promise<ContactResult> {
  const h = await headers();
  // our proxy (nginx) overwrites X-Forwarded-For with the real visitor, so it can't be faked
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');
  try {
    await apiFetch('/contact', {
      method: 'POST',
      body: JSON.stringify(input),
      cache: 'no-store',
      headers: ip ? { 'X-Forwarded-For': ip } : {},
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) {
      const m = error.body?.message ?? error.message;
      return { ok: false, errors: Array.isArray(m) ? m : [m] };
    }
    return { ok: false, errors: ['We could not send your message. Please call us instead.'] };
  }
}
