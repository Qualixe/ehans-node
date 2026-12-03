'use server';

import type { AdminLandingPage, LandingStatus } from '@ehans/shared';
import { errorMessages } from '@/lib/admin/form-errors';
import { refreshStorefront } from '@/lib/admin/refresh-storefront';
import { adminApi } from '@/lib/admin/session';

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    // the public /lp page reads the catalog cache
    refreshStorefront();
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: errorMessages(error).join(' ') };
  }
}

/** Create (id null) or edit a landing page from the popup (multipart: fields + hero image). */
export async function saveLanding(
  id: string | null,
  form: FormData,
): Promise<Result<AdminLandingPage>> {
  const body = new FormData();
  for (const [key, value] of form.entries()) {
    if (value instanceof File) {
      if (key === 'heroImage' && value.size > 0) body.set(key, value, value.name);
    } else body.set(key, value);
  }
  return run(() =>
    adminApi<AdminLandingPage>(id ? `/landing-pages/${id}` : '/landing-pages', {
      method: id ? 'PUT' : 'POST',
      body,
    }),
  );
}

/** Card buttons Publish / Pause. */
export async function setLandingStatus(
  id: string,
  status: LandingStatus,
): Promise<Result<AdminLandingPage>> {
  return run(() =>
    adminApi<AdminLandingPage>(`/landing-pages/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  );
}

export async function duplicateLanding(id: string): Promise<Result<AdminLandingPage>> {
  return run(() =>
    adminApi<AdminLandingPage>(`/landing-pages/${id}/duplicate`, { method: 'POST' }),
  );
}

export async function removeLanding(id: string): Promise<Result<null>> {
  return run(async () => {
    await adminApi(`/landing-pages/${id}`, { method: 'DELETE' });
    return null;
  });
}
