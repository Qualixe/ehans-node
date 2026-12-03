'use client';

import type { TwoFactorSetup } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { confirmTwoStep, disableTwoStep, startTwoStep } from '@/lib/admin/two-step-actions';

/**
 * Two-step login (authenticator app): set up with a key + a first code, or turn it off with a
 * code. Used in My account and on the required-setup page.
 */
export function TwoStepCard({
  enabled,
  required,
  onDone,
}: {
  enabled: boolean;
  /** the store requires it for this account: it can't be turned off here */
  required: boolean;
  /** where to go once it is on (the required-setup page sends the admin on to the panel) */
  onDone?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const begin = () =>
    start(async () => {
      setError(null);
      const r = await startTwoStep();
      if (!r.ok) return setError(r.error);
      setSetup(r.data);
      setCode('');
    });

  const confirm = () =>
    start(async () => {
      setError(null);
      const r = await confirmTwoStep(code);
      if (!r.ok) return setError(r.error);
      setSetup(null);
      setCode('');
      setDone(
        'Two-step login is on. Next time you sign in, the app code is asked after your password.',
      );
      if (onDone) router.push(onDone);
      else router.refresh();
    });

  const disable = () =>
    start(async () => {
      setError(null);
      const r = await disableTwoStep(code);
      if (!r.ok) return setError(r.error);
      setCode('');
      setDone('Two-step login is off.');
      router.refresh();
    });

  const codeInput = (
    <input
      className="admin-input max-w-40 font-mono tracking-widest"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      placeholder="123456"
      aria-label="Code from the app"
      value={code}
      onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
    />
  );

  return (
    <section className="admin-card space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-fg">Two-step login</h2>
          <p className="text-sm text-slate-400">
            After your password, a 6-digit code from an authenticator app on your phone (Google
            Authenticator, Microsoft Authenticator, Authy…). A stolen password alone can&rsquo;t
            sign in.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${enabled ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30' : 'text-slate-400 ring-ink-600'}`}
        >
          {enabled ? 'On' : 'Off'}
        </span>
      </div>

      {done ? <p className="text-sm text-emerald-400">{done}</p> : null}
      {error ? (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      {enabled ? (
        required ? (
          <p className="text-sm text-slate-400">
            The store requires two-step login for staff, so it stays on. Lost your phone? Ask the
            store owner to reset it.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {codeInput}
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={pending || code.replace(/\s/g, '').length !== 6}
              onClick={disable}
            >
              Turn off
            </button>
            <span className="text-xs text-slate-500">Type a current code to turn it off.</span>
          </div>
        )
      ) : setup ? (
        <ol className="list-decimal space-y-3 pl-5 text-sm text-slate-300">
          <li>
            In the app tap <b>Add</b> → <b>Enter a setup key</b>, and type this key (time based):
            <div className="mt-2 rounded-lg bg-ink-700 px-3 py-2 font-mono text-base tracking-wider text-fg select-all">
              {setup.secret.match(/.{1,4}/g)?.join(' ')}
            </div>
            <a href={setup.otpauthUrl} className="admin-link mt-1 inline-block text-xs">
              On this phone? Open it in the authenticator app
            </a>
          </li>
          <li>
            Type the 6-digit code the app shows:
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {codeInput}
              <button
                type="button"
                className="admin-btn-primary"
                disabled={pending || code.replace(/\s/g, '').length !== 6}
                onClick={confirm}
              >
                {pending ? 'Checking…' : 'Turn on'}
              </button>
            </div>
          </li>
        </ol>
      ) : (
        <button type="button" className="admin-btn-primary" disabled={pending} onClick={begin}>
          {pending ? 'Starting…' : 'Set up two-step login'}
        </button>
      )}
    </section>
  );
}
