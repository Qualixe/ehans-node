'use client';

import { ADMIN_PASSWORD_MIN } from '@ehans/shared';
import { useActionState, useState } from 'react';
import { acceptInvite, type InviteState } from './actions';

/** Staff invite: choose a password (twice), Show/Hide like the sign-in form. */
export function InviteForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(
    acceptInvite.bind(null, token),
    {},
  );
  const [show, setShow] = useState(false);
  return (
    <form action={action} noValidate>
      {/* lets password managers save the new password under the right email */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <div className="auth-field">
        <label htmlFor="password">New password</label>
        <div className="auth-input">
          <input
            id="password"
            name="password"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={ADMIN_PASSWORD_MIN}
            maxLength={200}
            required
            autoFocus
          />
          <button type="button" className="auth-toggle" onClick={() => setShow(!show)}>
            {show ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>
      <div className="auth-field">
        <label htmlFor="passwordConfirm">Repeat password</label>
        <div className="auth-input">
          <input
            id="passwordConfirm"
            name="passwordConfirm"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            maxLength={200}
            required
          />
        </div>
        <p className="auth-subtitle" style={{ margin: '6px 0 4px' }}>
          At least {ADMIN_PASSWORD_MIN} characters.
        </p>
      </div>
      {state.error ? (
        <p className="auth-error" role="alert" style={{ margin: '0 0 14px' }}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="auth-submit" disabled={pending} aria-busy={pending}>
        {pending ? 'Saving…' : 'Set password'}
      </button>
    </form>
  );
}
