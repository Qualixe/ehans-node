'use client';

import type { BdCourierKeyView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { removeFraudKey, saveFraudKey } from '@/app/admin/(panel)/settings/fraud/actions';
import { FormErrors } from './feedback';
import { FraudSwitch } from './panel/fraud-switch';

/** Settings → Fraud checker: the on/off switch and the BD Courier API key used by the fraud check. */
export function FraudKeyCard({
  initial,
  readOnly,
}: {
  initial: BdCourierKeyView;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [apiKey, setApiKey] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const finish = (r: Awaited<ReturnType<typeof saveFraudKey>>, text: string) => {
    if (!r.ok) return setErrors(r.errors);
    setView(r.data);
    setApiKey('');
    setNote(text);
    router.refresh();
  };

  return (
    <section className="admin-card space-y-5 p-6">
      <FormErrors errors={errors} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-fg">BD Courier (fraud check)</h2>
          <p className="text-sm text-slate-400">
            API key from your BD Courier account (bdcourier.com). It shows a customer&apos;s
            delivery and return history across couriers on the order page and the Fraud checker.
            Each check uses your BD Courier credit; results are saved and reused for a while.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
              view.complete
                ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
                : 'bg-ink-700 text-slate-400 ring-ink-600'
            }`}
          >
            {view.complete ? 'Key saved' : 'Not set up'}
          </span>
          <FraudSwitch on={view.on} canManage={!readOnly} />
        </div>
      </div>
      {view.fromEnv ? (
        <p className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-slate-300 ring-1 ring-blue-500/20">
          The key in use comes from the server&apos;s settings file. Saving here replaces it.
        </p>
      ) : null}
      <fieldset disabled={readOnly || pending} className="max-w-xl">
        <label htmlFor="bdc-key" className="admin-label flex items-center gap-2">
          API key
          {view.apiKeyHint ? (
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
              Saved {view.apiKeyHint}
            </span>
          ) : null}
        </label>
        <input
          id="bdc-key"
          type="password"
          autoComplete="off"
          maxLength={300}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          className="admin-input font-mono"
          placeholder={view.apiKeyHint ? 'Leave empty to keep the saved value' : ''}
        />
      </fieldset>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-ink-600 pt-5">
          <button
            type="button"
            className="admin-btn-primary"
            disabled={pending || !apiKey.trim()}
            onClick={() => {
              setErrors([]);
              setNote(null);
              start(async () =>
                finish(await saveFraudKey(apiKey), 'Saved. Fraud checks use this key now.'),
              );
            }}
          >
            {pending ? 'Saving…' : 'Save'}
          </button>
          {view.complete && !view.fromEnv ? (
            <button
              type="button"
              className="admin-link text-sm"
              disabled={pending}
              onClick={() => {
                if (!confirm('Remove the saved BD Courier key? Fraud checks will stop.')) return;
                setErrors([]);
                start(async () => finish(await removeFraudKey(), 'Key removed.'));
              }}
            >
              Remove key
            </button>
          ) : null}
          {note ? <span className="text-sm text-emerald-400">{note}</span> : null}
        </div>
      ) : null}
      <p className="text-xs text-slate-500">
        Try it in Fraud checker with any number: a result means the key works (one check uses
        credit).
      </p>
    </section>
  );
}
