'use client';

import { ADMIN_PASSWORD_MIN, type AdminUser } from '@ehans/shared';
import { useActionState } from 'react';
import type { AccountFormState } from '@/app/admin/(panel)/account/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

type Action = (prev: AccountFormState, form: FormData) => Promise<AccountFormState>;

/** My account → your details. */
export function ProfileForm({ user, action }: { user: AdminUser; action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <section className="admin-card space-y-4 p-6">
      <h2 className="font-bold text-fg">Your details</h2>
      <FormErrors errors={state.errors} />
      <form action={formAction} onSubmit={submitKeepingValues(formAction)} className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <div>
            <label htmlFor="name" className="admin-label">
              Name *
            </label>
            <input
              id="name"
              name="name"
              defaultValue={user.name}
              required
              maxLength={100}
              autoComplete="name"
              className="admin-input"
            />
          </div>
          <div>
            <label htmlFor="email" className="admin-label">
              Email *
            </label>
            <input
              id="email"
              name="email"
              type="email"
              defaultValue={user.email ?? ''}
              required
              maxLength={254}
              autoComplete="email"
              className="admin-input"
            />
            <p className="mt-1 text-xs text-slate-500">You sign in with this email.</p>
          </div>
          <button type="submit" className="admin-btn-primary" aria-busy={pending}>
            {pending ? 'Saving…' : 'Save details'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}

/** My account → change password. */
export function PasswordForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <section className="admin-card space-y-4 p-6">
      <div>
        <h2 className="font-bold text-fg">Change password</h2>
        <p className="mt-1 text-sm text-slate-400">
          Your other devices are signed out. This one stays signed in.
        </p>
      </div>
      <FormErrors errors={state.errors} />
      <form action={formAction} onSubmit={submitKeepingValues(formAction)}>
        <fieldset disabled={pending} className="space-y-4">
          <div>
            <label htmlFor="currentPassword" className="admin-label">
              Current password *
            </label>
            <input
              id="currentPassword"
              name="currentPassword"
              type="password"
              required
              maxLength={200}
              autoComplete="current-password"
              className="admin-input"
            />
          </div>
          <div>
            <label htmlFor="newPassword" className="admin-label">
              New password *
            </label>
            <input
              id="newPassword"
              name="newPassword"
              type="password"
              required
              minLength={ADMIN_PASSWORD_MIN}
              maxLength={200}
              autoComplete="new-password"
              className="admin-input"
            />
            <p className="mt-1 text-xs text-slate-500">At least {ADMIN_PASSWORD_MIN} characters.</p>
          </div>
          <div>
            <label htmlFor="newPasswordConfirm" className="admin-label">
              Repeat new password *
            </label>
            <input
              id="newPasswordConfirm"
              name="newPasswordConfirm"
              type="password"
              required
              minLength={ADMIN_PASSWORD_MIN}
              maxLength={200}
              autoComplete="new-password"
              className="admin-input"
            />
          </div>
          <button type="submit" className="admin-btn-primary" aria-busy={pending}>
            {pending ? 'Changing…' : 'Change password'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}
